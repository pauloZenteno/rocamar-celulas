const express = require('express');
const router = express.Router();
const merchController = require('../controllers/merchController');

// Rutas para el ERP de Rocamerch
router.get('/productos', merchController.getProductos);
router.post('/ventas', merchController.registrarVenta);
router.get('/finanzas', merchController.getFlujoCaja);
router.put('/stock', merchController.ajustarStock);
router.post('/compras', merchController.registrarCompra);
router.post('/corte-caja', merchController.registrarCorteCaja);

// Rutas de Cuentas por Cobrar
router.get('/pendientes', merchController.getPendientes);
router.put('/pendientes/:id', merchController.pagarPendiente);

// Rutas de Diseños
router.post('/disenos', merchController.crearDiseno);
router.put('/disenos/:nombre_original', merchController.editarDiseno);

// Rutas de Transacciones Detalladas y Movimientos Manuales
router.get('/transaccion/:id', merchController.getDetallesTransaccion);
router.post('/movimiento', merchController.registrarMovimientoManual);

module.exports = router;