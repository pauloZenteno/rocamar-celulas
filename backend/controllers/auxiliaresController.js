const pool = require('../config/db');

const obtenerAuxiliares = async (req, res) => {
    try {
        const result = await pool.query('SELECT id, nombre, apellido FROM auxiliares ORDER BY nombre ASC');
        res.json(result.rows);
    } catch (error) {
        console.error(error.message);
        res.status(500).json({ error: 'Error al obtener los auxiliares' });
    }
};

module.exports = { obtenerAuxiliares };