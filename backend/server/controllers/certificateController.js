const QRCode = require('qrcode');
const certService = require('../services/certificateService');
const courseCertificate = require('../services/courseCertificate');
const certModel = require('../models/certificateModel');
const userModel = require('../models/userModel');
const signer = require('../services/certificateSigner');
const httpError = require('../utils/httpError');
const asyncHandler = require('../utils/asyncHandler');

const websiteUrl = () => (process.env.WEBSITE_URL || 'http://localhost:5173').replace(/\/+$/, '');
const baseUrl = () => process.env.PUBLIC_BASE_URL || `http://localhost:${process.env.PORT || 3000}`;

exports.eligibility = asyncHandler(async (req, res) => {
  const { evidence, ...data } = await certService.evaluateEligibility(req.user.id); // eslint-disable-line no-unused-vars
  res.json({ success: true, data });
});

exports.issue = asyncHandler(async (req, res) => {
  const user = await userModel.findById(req.user.id);
  try {
    const data = await certService.issue(user);
    res.status(201).json({ success: true, message: 'Certificate issued and digitally signed', data });
  } catch (err) {
    if (err.requirements) return res.status(err.status).json({ success: false, message: err.message, requirements: err.requirements });
    throw err;
  }
});

// POST /api/certificates/course : for finishing the whole website course
exports.issueCourse = asyncHandler(async (req, res) => {
  const user = await userModel.findById(req.user.id);
  const data = await courseCertificate.issue(user, req.body.name);
  res.status(201).json({ success: true, message: 'Certificate issued and digitally signed', data });
});

exports.mine = asyncHandler(async (req, res) => {
  const list = await certModel.listByUser(req.user.id);
  res.json({ success: true, count: list.length, data: list });
});

// PUBLIC: GET /api/verify/:certId
exports.verify = asyncHandler(async (req, res) => {
  const result = await certService.verify(req.params.certId);
  if (!result) return res.status(404).json({ success: false, valid: false, message: 'No certificate with this id' });
  res.json({ success: true, data: result });
});

exports.publicKey = (req, res) => {
  res.type('text/plain').send(signer.publicKeyPem());
};

// PUBLIC: QR code (PNG) pointing at the verification URL
exports.qr = asyncHandler(async (req, res) => {
  if (!(await certModel.findById(req.params.certId))) throw httpError(404, 'No certificate with this id');
  const png = await QRCode.toBuffer(`${baseUrl()}/api/verify/${req.params.certId}`, { type: 'png', width: 300, margin: 2 });
  res.type('image/png').send(png);
});

// PUBLIC: QR code (SVG) for people. It opens the website's page for this certificate and carries the start of
// its fingerprint, so a code copied onto another certificate is noticed.
exports.websiteQr = asyncHandler(async (req, res) => {
  const cert = await certModel.findById(req.params.certId);
  if (!cert) throw httpError(404, 'No certificate with this id');
  const link = `${websiteUrl()}/verify/${cert.certificate_id}?code=${cert.sha256_hash.slice(0, 16)}`;
  res.type('image/svg+xml').send(await QRCode.toString(link, { type: 'svg', margin: 2, errorCorrectionLevel: 'M' }));
});

// Instructors / admins only
exports.revoke = asyncHandler(async (req, res) => {
  if (!(await certModel.revoke(req.params.certId))) throw httpError(404, 'No certificate with this id');
  res.json({ success: true, message: `Certificate ${req.params.certId} revoked. Public verification now reports REVOKED.` });
});
