// 브라우저에서 서버로 사진과 성분표를 보낸다.

/** 같은 요청을 다시 보내면 성공할 수 있는 오류 */
export class RetryableError extends Error {}

export async function postForResult<T>(url: string, init: RequestInit): Promise<T> {
  const res = await fetch(url, { method: 'POST', ...init }).catch(() => {
    throw new RetryableError('서버에 연결하지 못했습니다. 인터넷 연결을 확인하고 다시 시도해 주세요.');
  });
  if (res.status === 413) {
    throw new Error('사진 용량이 너무 큽니다. 더 가까이 찍거나 다른 사진으로 시도해 주세요.');
  }
  const data = await res.json().catch(() => null);
  if (res.ok && data) return data;
  const message = data?.error || '일시적인 문제가 생겼습니다. 잠시 뒤 다시 시도해 주세요.';
  throw res.status >= 500 || res.ok ? new RetryableError(message) : new Error(message);
}

/** 휴대폰 사진이 Vercel의 4.5MB 제한에 걸리지 않도록 줄인다. 작은 글자가 뭉개지지 않게 필요한 만큼만 줄인다. */
export async function compressImage(file: File, maxSize = 2400, quality = 0.85): Promise<File> {
  return new Promise((resolve) => {
    const img = new Image();
    const url = URL.createObjectURL(file);

    img.onload = () => {
      URL.revokeObjectURL(url);
      const scale = Math.min(1, maxSize / Math.max(img.width, img.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(img.width * scale);
      canvas.height = Math.round(img.height * scale);
      const ctx = canvas.getContext('2d');
      if (!ctx) return resolve(file);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      canvas.toBlob(
        (blob) => resolve(blob ? new File([blob], 'scan.jpg', { type: 'image/jpeg' }) : file),
        'image/jpeg',
        quality
      );
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      resolve(file);
    };
    img.src = url;
  });
}
