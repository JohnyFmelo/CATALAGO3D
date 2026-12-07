export interface ResizedPhoto {
  dataUrl: string;
  sizeKb: number;
}

export async function resizeImageFile(file: File): Promise<ResizedPhoto> {
  const rawUrl = await readFileAsDataUrl(file);
  return resizeDataUrl(rawUrl);
}

export async function resizeDataUrl(sourceUrl: string): Promise<ResizedPhoto> {
  const image = await loadImage(sourceUrl);

  const maxDimension = 640;
  let width = image.naturalWidth || image.width;
  let height = image.naturalHeight || image.height;

  if (width > maxDimension || height > maxDimension) {
    if (width >= height) {
      height = Math.round((height / width) * maxDimension);
      width = maxDimension;
    } else {
      width = Math.round((width / height) * maxDimension);
      height = maxDimension;
    }
  }

  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, width);
  canvas.height = Math.max(1, height);
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Não foi possível processar a imagem neste navegador.');
  }

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(image, 0, 0, canvas.width, canvas.height);

  // Compress so multiple gallery photos (up to 10) fit comfortably in Firestore docs (< 1 MB)
  const qualities = [0.72, 0.58, 0.45, 0.34];
  let dataUrl = canvas.toDataURL('image/jpeg', 0.72);

  for (const quality of qualities) {
    dataUrl = canvas.toDataURL('image/jpeg', quality);
    if (dataUrl.length <= 70000) {
      break;
    }
  }

  if (dataUrl.length > 70000) {
    const smallCanvas = document.createElement('canvas');
    smallCanvas.width = Math.max(1, Math.round(canvas.width * 0.65));
    smallCanvas.height = Math.max(1, Math.round(canvas.height * 0.65));
    const smallCtx = smallCanvas.getContext('2d');
    if (smallCtx) {
      smallCtx.drawImage(canvas, 0, 0, smallCanvas.width, smallCanvas.height);
      for (const quality of [0.52, 0.4, 0.28]) {
        dataUrl = smallCanvas.toDataURL('image/jpeg', quality);
        if (dataUrl.length <= 75000) {
          break;
        }
      }
    }
  }

  const sizeKb = Math.max(1, Math.round((dataUrl.length * 3) / 4 / 1024));
  return { dataUrl, sizeKb };
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Falha ao ler o arquivo de imagem.'));
    reader.onload = () => resolve(String(reader.result));
    reader.readAsDataURL(file);
  });
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Formato de imagem inválido.'));
    img.src = src;
  });
}
