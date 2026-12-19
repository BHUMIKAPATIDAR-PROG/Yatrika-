const { v2: cloudinary } = require('cloudinary');
const env = require('../config/env');
const ApiError = require('../utils/ApiError');

if (env.cloudinaryConfigured) {
  cloudinary.config({
    cloud_name: env.cloudinary.cloudName,
    api_key: env.cloudinary.apiKey,
    api_secret: env.cloudinary.apiSecret,
    secure: true,
  });
}

function uploadBuffer(buffer, folder = 'yatrika/buses') {
  if (!env.cloudinaryConfigured) {
    throw new ApiError(
      503,
      'Image uploads are not configured. Set the CLOUDINARY_* variables on the server (or paste an image URL instead).'
    );
  }
  return new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      { folder, resource_type: 'image', transformation: [{ width: 1600, crop: 'limit', quality: 'auto' }] },
      (err, result) => (err ? reject(new ApiError(502, `Image upload failed: ${err.message}`)) : resolve(result))
    );
    stream.end(buffer);
  });
}

async function destroy(publicId) {
  if (!env.cloudinaryConfigured || !publicId) return;
  try {
    await cloudinary.uploader.destroy(publicId);
  } catch (e) {
    console.error('[cloudinary] destroy failed:', e.message);
  }
}

module.exports = { uploadBuffer, destroy };
