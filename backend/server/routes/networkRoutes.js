// Networks + Devices.  Mounted at /api in app.js
const router = require('express').Router();
const { authenticate } = require('../middleware/auth');
const validate = require('../middleware/validate');
const networkCtrl = require('../controllers/networkController');
const deviceCtrl = require('../controllers/deviceController');
const networkSchemas = require('../validators/networkSchemas');
const deviceSchemas = require('../validators/deviceSchemas');

// Networks
router.post('/networks', authenticate, validate(networkSchemas.create), networkCtrl.create);
router.get('/networks', authenticate, networkCtrl.list);
router.get('/networks/:networkId', authenticate, networkCtrl.get);
router.get('/networks/:networkId/topology', authenticate, networkCtrl.topology);
router.put('/networks/:networkId', authenticate, validate(networkSchemas.update), networkCtrl.update);
router.delete('/networks/:networkId', authenticate, networkCtrl.remove);

// Devices
router.post('/networks/:networkId/devices', authenticate, validate(deviceSchemas.create), deviceCtrl.create);
router.get('/networks/:networkId/devices', authenticate, deviceCtrl.listByNetwork);
router.get('/devices/:deviceId', authenticate, deviceCtrl.get);
router.put('/devices/:deviceId', authenticate, validate(deviceSchemas.update), deviceCtrl.update);
router.delete('/devices/:deviceId', authenticate, deviceCtrl.remove);

module.exports = router;
