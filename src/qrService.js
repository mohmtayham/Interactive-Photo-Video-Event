const QRCode = require('qrcode');

async function generateQRDataURL(text, options = {}) {
  return QRCode.toDataURL(text, {
    width: options.width || 320,
    margin: options.margin ?? 2,
    color: {
      dark: options.dark || '#0f172a',
      light: options.light || '#ffffff'
    },
    errorCorrectionLevel: 'M'
  });
}

module.exports = {
  generateQRDataURL
};
