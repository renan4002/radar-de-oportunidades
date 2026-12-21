import { jsonResponse, requireAdminApi } from '../../../lib/auth.js';
import { uploadProductImage } from '../../../lib/admin.js';
import { ALLOWED_IMAGE_MIME_TYPES, MAX_IMAGE_SIZE_BYTES } from '../../../lib/constants.js';
import { detectImageMimeFromBytes } from '../../../lib/security.js';

const MIME_TO_EXT = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/avif': 'avif',
};

export async function POST(context) {
  const guard = await requireAdminApi(context);
  if (guard.response) return guard.response;

  let formData;
  try {
    formData = await context.request.formData();
  } catch {
    return jsonResponse({ error: 'Envio de arquivo inválido.' }, 400);
  }

  const file = formData.get('file');
  if (!file || typeof file === 'string' || typeof file.arrayBuffer !== 'function') {
    return jsonResponse({ error: 'Selecione uma imagem para enviar.' }, 400);
  }

  if (file.size === 0 || file.size > MAX_IMAGE_SIZE_BYTES) {
    return jsonResponse(
      { error: 'A imagem deve ter entre 1 byte e 5 MB.' },
      400
    );
  }

  const bytes = new Uint8Array(await file.arrayBuffer());
  const detectedMime = detectImageMimeFromBytes(bytes);

  if (!detectedMime || !ALLOWED_IMAGE_MIME_TYPES.includes(detectedMime)) {
    return jsonResponse(
      { error: 'Formato não suportado. Envie uma imagem JPEG, PNG, WebP ou AVIF válida.' },
      400
    );
  }

  const upload = await uploadProductImage(guard.ctx.supabase, {
    bytes,
    extension: MIME_TO_EXT[detectedMime] || 'bin',
    contentType: detectedMime,
  });

  if (!upload.ok) {
    return jsonResponse({ error: upload.error }, 500);
  }

  return jsonResponse({ url: upload.publicUrl, path: upload.path }, 201);
}
