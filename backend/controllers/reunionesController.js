const pool = require('../config/db');

const registrarReunion = async (req, res) => {
    const { celula_id, fecha } = req.body;
    if (!celula_id || !fecha) return res.status(400).json({ error: 'Faltan datos' });

    try {
        const result = await pool.query('INSERT INTO reuniones (celula_id, fecha) VALUES ($1, $2) RETURNING *', [celula_id, fecha]);
        res.status(201).json({ mensaje: 'Reunión registrada', reunion: result.rows[0] });
    } catch (error) {
        res.status(500).json({ error: 'Error al registrar' });
    }
};

// NUEVA: Obtener historial
const obtenerReunionesPorCelula = async (req, res) => {
    const { celula_id } = req.params;
    try {
        // Traemos las fechas ordenadas de la más reciente a la más antigua
        const result = await pool.query(
            'SELECT id, fecha FROM reuniones WHERE celula_id = $1 ORDER BY fecha DESC',
            [celula_id]
        );
        res.json(result.rows);
    } catch (error) {
        res.status(500).json({ error: 'Error al obtener el historial' });
    }
};

// NUEVA: Eliminar reunión
const eliminarReunion = async (req, res) => {
    const { id } = req.params;
    try {
        await pool.query('DELETE FROM reuniones WHERE id = $1', [id]);
        res.json({ mensaje: 'Reunión eliminada' });
    } catch (error) {
        res.status(500).json({ error: 'Error al eliminar' });
    }
};

module.exports = { registrarReunion, obtenerReunionesPorCelula, eliminarReunion };