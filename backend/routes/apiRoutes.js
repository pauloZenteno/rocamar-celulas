const express = require('express');
const router = express.Router();

const { obtenerCelulas, crearCelulaConReunion } = require('../controllers/celulasController');
const { registrarReunion, obtenerReunionesPorCelula, eliminarReunion } = require('../controllers/reunionesController');
const { obtenerAuxiliares } = require('../controllers/auxiliaresController');
const { verificarToken } = require('../middlewares/authMiddleware');

router.get('/celulas', verificarToken, obtenerCelulas);
router.post('/celulas', verificarToken, crearCelulaConReunion);
router.post('/reuniones', verificarToken, registrarReunion);
router.get('/auxiliares', verificarToken, obtenerAuxiliares);

// NUEVAS RUTAS
router.get('/celulas/:celula_id/reuniones', verificarToken, obtenerReunionesPorCelula);
router.delete('/reuniones/:id', verificarToken, eliminarReunion);

module.exports = router;