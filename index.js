const express = require('express');
const mongoose = require('mongoose');
const multer = require('multer');

const app = express();
const port = 3000;
const mongoURI = 'mongodb://127.0.0.1:27017/fileDB';

// Connect to MongoDB
mongoose.connect(mongoURI, { useNewUrlParser: true, useUnifiedTopology: true })
    .then(() => console.log('MongoDB connected'))
    .catch(err => console.error('MongoDB connection error:', err));

// Initialize GridFS
let gfs;
const conn = mongoose.connection;
conn.once('open', () => {
    gfs = new mongoose.mongo.GridFSBucket(conn.db, {
        bucketName: 'uploads'
    });
});

// Configure Multer
const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 50 * 1024 * 1024 },
    fileFilter: (req, file, cb) => {
        const allowedTypes = [
            'image/jpeg', 'image/png', 'image/gif',
            'application/pdf', 'text/csv',
            'video/mp4', 'video/mpeg',
            'audio/mpeg', 'audio/wav',
            'application/zip', 'text/plain'
        ];
        if (allowedTypes.includes(file.mimetype)) {
            cb(null, true);
        } else {
            cb(new Error(`Unsupported file type: ${file.mimetype}`), false);
        }
    }
});

app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Serve upload form with AJAX support
app.get('/', (req, res) => {
    res.send(`
        <!DOCTYPE html>
        <html>
        <head>
            <title>File Upload</title>
        </head>
        <body>
            <h1>Upload File</h1>
            <input type="file" id="fileInput" />
            <button onclick="uploadFile()">Upload</button>
            <h2>Uploaded Files</h2>
            <ul id="fileList"></ul>
            <div id="fileDisplay"></div>
            <script>
                // Upload file via AJAX
                async function uploadFile() {
                    const fileInput = document.getElementById('fileInput');
                    const file = fileInput.files[0];
                    if (!file) {
                        alert('Please select a file');
                        return;
                    }

                    const formData = new FormData();
                    formData.append('file', file);

                    try {
                        const response = await fetch('/upload', {
                            method: 'POST',
                            body: formData
                        });
                        const result = await response.json();
                        if (response.ok) {
                            alert(result.message);
                            loadFiles(); // Refresh file list
                        } else {
                            alert(result.message);
                        }
                    } catch (err) {
                        alert('Error uploading file: ' + err.message);
                    }
                }

                // Load list of uploaded files
                async function loadFiles() {
                    try {
                        const response = await fetch('/files');
                        const files = await response.json();
                        const fileList = document.getElementById('fileList');
                        fileList.innerHTML = '';
                        files.forEach(file => {
                            const li = document.createElement('li');
                            li.innerHTML = \`<a href="#" onclick="displayFile('\${file._id}', '\${file.contentType}')">\${file.filename}</a>\`;
                            fileList.appendChild(li);
                        });
                    } catch (err) {
                        console.error('Error loading files:', err);
                    }
                }

                // Display or download file
                async function displayFile(fileId, contentType) {
                    try {
                        const response = await fetch(\`/file/\${fileId}\`);
                        if (!response.ok) {
                            throw new Error('File not found');
                        }

                        const fileDisplay = document.getElementById('fileDisplay');
                        fileDisplay.innerHTML = '';

                        if (contentType.startsWith('image/')) {
                            const blob = await response.blob();
                            const url = URL.createObjectURL(blob);
                            const img = document.createElement('img');
                            img.src = url;
                            img.style.maxWidth = '500px';
                            fileDisplay.appendChild(img);
                        } else if (contentType === 'application/pdf') {
                            const blob = await response.blob();
                            const url = URL.createObjectURL(blob);
                            const iframe = document.createElement('iframe');
                            iframe.src = url;
                            iframe.width = '100%';
                            iframe.height = '600px';
                            fileDisplay.appendChild(iframe);
                        } else {
                            // For non-displayable files, trigger download
                            const blob = await response.blob();
                            const url = URL.createObjectURL(blob);
                            const a = document.createElement('a');
                            a.href = url;
                            a.download = fileId; // Use fileId or fetch filename
                            a.click();
                            URL.revokeObjectURL(url);
                        }
                    } catch (err) {
                        alert('Error displaying file: ' + err.message);
                    }
                }

                // Load files on page load
                window.onload = loadFiles;
            </script>
        </body>
        </html>
    `);
});

// Upload file route
app.post('/upload', upload.single('file'), async (req, res) => {
    try {
        if (!req.file) {
            return res.status(400).json({ message: 'No file uploaded' });
        }

        const { originalname, mimetype, buffer } = req.file;
        const uploadStream = gfs.openUploadStream(originalname, {
            contentType: mimetype
        });

        uploadStream.write(buffer);
        uploadStream.end();

        uploadStream.on('finish', () => {
            res.json({
                message: 'File uploaded successfully',
                fileId: uploadStream.id,
                filename: originalname
            });
        });

        uploadStream.on('error', (err) => {
            res.status(500).json({ message: 'Error uploading file', error: err.message });
        });
    } catch (err) {
        res.status(500).json({ message: 'Server error', error: err.message });
    }
});

// Retrieve file route
app.get('/file/:fileId', async (req, res) => {
    try {
        const fileId = new mongoose.Types.ObjectId(req.params.fileId);
        const files = await gfs.find({ _id: fileId }).toArray();
        if (!files || files.length === 0) {
            return res.status(404).json({ message: 'File not found' });
        }

        res.set('Content-Type', files[0].contentType);
        const downloadStream = gfs.openDownloadStream(fileId);
        downloadStream.pipe(res);

        downloadStream.on('error', (err) => {
            res.status(500).json({ message: 'Error retrieving file', error: err.message });
        });
    } catch (err) {
        res.status(500).json({ message: 'Invalid file ID', error: err.message });
    }
});

// List all files route
app.get('/files', async (req, res) => {
    try {
        const files = await gfs.find().toArray();
        res.json(files);
    } catch (err) {
        res.status(500).json({ message: 'Error retrieving files', error: err.message });
    }
});

app.listen(port, () => console.log(`Server running on http://localhost:${port}`));