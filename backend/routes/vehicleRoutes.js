const express = require('express');
const audit = require('../audit');
const { list } = require('../utils/paged');
const sendError = require('../utils/sendError');
const { requireAuth, requireRole } = require('../middleware/auth');
const validate = require('../middleware/validate');
const { createVehicleRules, updateVehicleRules } = require('../validators');
const router = express.Router();

// Add Vehicle
router.post('/vehicles', requireAuth, requireRole('Admin', 'Staff'), validate(...createVehicleRules), async (req, res) => {
    const { owner_id, vehicle_number, model, vehicle_type, chassis_number, color } = req.body;
    try {
        await audit.create(req.user, 'vehicle', { owner_id, vehicle_number, model, vehicle_type, chassis_number, color });
        res.send('Vehicle added successfully');
    } catch (err) {
        sendError(res, err);
    }
});

// Get Vehicles
router.get('/vehicles', requireAuth, requireRole('Admin', 'Staff'), async (req, res) => {
    try {
        res.json(await list(req.query, {
            columns: 'v.*, u.name AS owner_name',
            from: 'vehicles v LEFT JOIN users u ON u.user_id = v.owner_id',
            key: 'v.vehicle_id',
            sort: {
                vehicle_id: 'v.vehicle_id', owner_name: 'u.name', vehicle_number: 'v.vehicle_number', model: 'v.model',
                vehicle_type: 'v.vehicle_type', color: 'v.color', chassis_number: 'v.chassis_number',
            },
            search: ['u.name', 'v.vehicle_number', 'v.model', 'v.vehicle_type', 'v.color', 'v.chassis_number'],
        }));
    } catch (err) {
        sendError(res, err);
    }
});

// Update Vehicle
router.put('/vehicles/:id', requireAuth, requireRole('Admin', 'Staff'), validate(...updateVehicleRules), async (req, res) => {
    const { vehicle_number, model, vehicle_type, chassis_number, color } = req.body;
    try {
        const found = await audit.update(req.user, 'vehicle', req.params.id, { vehicle_number, model, vehicle_type, chassis_number, color });
        if (!found) return res.status(404).json({ error: 'Vehicle not found' });
        res.send('Vehicle updated successfully');
    } catch (err) {
        sendError(res, err);
    }
});

// Delete Vehicle
router.delete('/vehicles/:id', requireAuth, requireRole('Admin', 'Staff'), async (req, res) => {
    try {
        const found = await audit.remove(req.user, 'vehicle', req.params.id);
        if (!found) return res.status(404).json({ error: 'Vehicle not found' });
        res.send('Vehicle deleted successfully');
    } catch (err) {
        sendError(res, err);
    }
});

module.exports = router;
