const express = require('express');
const cors = require('cors');
require('dotenv').config({ path: '../.env' });
const pool = require('./config/db'); 

const authRoutes = require('./routes/authRoutes');
const apiRoutes = require('./routes/apiRoutes'); // <-- Importamos las nuevas rutas

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json());

// Registro de Rutas
app.use('/api/auth', authRoutes);
app.use('/api/dashboard', apiRoutes); // <-- Conectamos las rutas al servidor

app.listen(PORT, () => {
    console.log(`Servidor ejecutándose en http://localhost:${PORT}`);
});