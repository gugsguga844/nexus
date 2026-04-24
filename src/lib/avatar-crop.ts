'use client';

type CropArea = {
  width: number;
  height: number;
  x: number;
  y: number;
};

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new window.Image();
    image.addEventListener('load', () => resolve(image));
    image.addEventListener('error', () => reject(new Error('Failed to load image for cropping.')));
    image.src = src;
  });
}

export async function createCroppedAvatar(params: {
  imageSrc: string;
  crop: CropArea;
  mimeType: string;
  fileName: string;
}): Promise<File> {
  const image = await loadImage(params.imageSrc);
  const canvas = document.createElement('canvas');
  canvas.width = params.crop.width;
  canvas.height = params.crop.height;

  const context = canvas.getContext('2d');
  if (!context) {
    throw new Error('Failed to initialize crop canvas.');
  }

  context.drawImage(
    image,
    params.crop.x,
    params.crop.y,
    params.crop.width,
    params.crop.height,
    0,
    0,
    params.crop.width,
    params.crop.height
  );

  const blob = await new Promise<Blob | null>((resolve) => {
    canvas.toBlob(resolve, params.mimeType, 0.92);
  });

  if (!blob) {
    throw new Error('Failed to export cropped avatar.');
  }

  const extension = params.mimeType === 'image/png'
    ? 'png'
    : params.mimeType === 'image/webp'
      ? 'webp'
      : 'jpg';

  return new File([blob], `avatar-cropped.${extension}`, { type: params.mimeType || 'image/jpeg' });
}
