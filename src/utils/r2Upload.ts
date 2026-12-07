import { auth } from '../lib/firebase';

export async function uploadPhotoToR2IfConfigured(
  photoOrDataUrl: string,
): Promise<string> {
  if (!photoOrDataUrl || !photoOrDataUrl.startsWith('data:image/')) {
    return photoOrDataUrl;
  }

  const user = auth.currentUser;
  if (!user) {
    return photoOrDataUrl;
  }

  try {
    const idToken = await user.getIdToken();
    const res = await fetch('/api/r2-upload', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify({ dataUrl: photoOrDataUrl }),
    });

    if (!res.ok) {
      return photoOrDataUrl;
    }

    const data = (await res.json()) as { url?: string };
    return typeof data.url === 'string' && data.url.startsWith('http')
      ? data.url
      : photoOrDataUrl;
  } catch {
    return photoOrDataUrl;
  }
}
