const { v2: cloudinary } = require('cloudinary');

let configured = false;

function isCloudinaryEnabled() {
  return Boolean(
    process.env.CLOUDINARY_CLOUD_NAME &&
      process.env.CLOUDINARY_API_KEY &&
      process.env.CLOUDINARY_API_SECRET
  );
}

function ensureConfigured() {
  if (configured) return;
  cloudinary.config({
    cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
    api_key: process.env.CLOUDINARY_API_KEY,
    api_secret: process.env.CLOUDINARY_API_SECRET,
    secure: true,
  });
  configured = true;
}

function uploadBufferToCloudinary(
  buffer,
  folder = 'friendapp',
  resourceType = 'auto',
  originalFilename = ''
) {
  ensureConfigured();
  return new Promise((resolve, reject) => {
    const options = {
      folder,
      resource_type: resourceType,
    };
    if (resourceType === 'raw' && originalFilename) {
      const safeBase = originalFilename.replace(/[^a-zA-Z0-9._-]/g, '_');
      options.public_id = `${Date.now()}-${safeBase}`;
      options.use_filename = true;
    }

    const stream = cloudinary.uploader.upload_stream(options, (error, result) => {
      if (error) return reject(error);
      const detectedType =
        resourceType === 'raw'
          ? 'document'
          : result.resource_type === 'video'
            ? 'video'
            : 'image';
      resolve({
        url: result.secure_url,
        publicId: result.public_id,
        type: detectedType,
      });
    });
    stream.end(buffer);
  });
}

async function deleteFromCloudinary(publicId, type = 'image') {
  if (!publicId || !isCloudinaryEnabled()) return;
  ensureConfigured();
  const resourceType = type === 'video' ? 'video' : type === 'document' ? 'raw' : 'image';
  try {
    await cloudinary.uploader.destroy(publicId, { resource_type: resourceType });
  } catch (err) {
    console.warn(`Cloudinary delete failed for ${publicId}:`, err.message);
  }
}

module.exports = {
  isCloudinaryEnabled,
  uploadBufferToCloudinary,
  deleteFromCloudinary,
};
