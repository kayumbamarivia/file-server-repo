const mongoose = require('mongoose');
const mongoURI = 'mongodb://127.0.0.1:27017/fileDB';

// Connect to MongoDB
mongoose.connect(mongoURI, { useNewUrlParser: true, useUnifiedTopology: true })
    .then(() => console.log('MongoDB connected'))
    .catch(err => console.error('MongoDB connection error:', err));
