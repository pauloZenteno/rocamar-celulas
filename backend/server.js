const express = require('express');
const cors = require('cors');
const path = require('path'); // <-- Importamos la librería nativa para manejar rutas
require('dotenv').config({ path: '../.env' });
const pool = require('./config/db'); 

const authRoutes = require('./routes/authRoutes');
const apiRoutes = require('./routes/apiRoutes'); 
const merchRoutes = require('./routes/merchRoutes');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json());

// Servir la carpeta frontend completa al navegador
app.use(express.static(path.join(__dirname, '../frontend')));

// Registro de Rutas API
app.use('/api/auth', authRoutes);
app.use('/api/dashboard', apiRoutes); 
app.use('/api/merch', merchRoutes);

app.listen(PORT, () => {
    console.log(`Servidor ejecutándose en http://localhost:${PORT}`);
});