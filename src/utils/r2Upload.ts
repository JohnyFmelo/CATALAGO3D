import { auth } from '../lib/firebase';

let r2DisabledForSession = false;

export function isR2DisabledForSession(): boolean {
  return r2DisabledForSession;
}

export async function uploadPhotoToR2IfConfigured(
  photoOrDataUrl: string,
): Promise<string> {
  if (!photoOrDataUrl || !photoOrDataUrl.startsWith('data:image/')) {
    return photoOrDataUrl;
  }
  if (r2DisabledForSession) {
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

    if (res.status === 501) {
      r2DisabledForSession = true;
      return photoOrDataUrl;
    }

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
