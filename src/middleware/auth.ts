import type { Request, Response, NextFunction } from 'express';
import type { DecodedIdToken } from 'firebase-admin/auth';
import { adminAuth } from '../lib/firebase-admin.ts';
import { getAuthorizedAdminEmailSet, normalizeAdminEmail } from '../lib/adminUsersStore.ts';

export interface AuthRequest extends Request {
  user?: DecodedIdToken;
}

export async function isAuthorizedAdminToken(decoded: DecodedIdToken): Promise<boolean> {
  const email = typeof decoded.email === 'string' ? normalizeAdminEmail(decoded.email) : '';
  if (!email) return false;
  if (decoded.email_verified !== true) return false;
  const provider = decoded.firebase?.sign_in_provider;
  if (provider && provider !== 'google.com') return false;
  const allowlist = await getAuthorizedAdminEmailSet();
  return allowlist.has(email);
}

/**
 * Strictly locks all /api/admin/* routes to authorized application administrators
 * signed in with a verified Google account via Firebase Authentication.
 */
export const requireAdmin = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({
      error: 'Authentification Google administrateur requise.',
      code: 'AUTH_REQUIRED',
    });
    return;
  }

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token || token.length > 8192) {
    res.status(401).json({
      error: 'Jeton d’authentification manquant ou invalide.',
      code: 'TOKEN_INVALID',
    });
    return;
  }

  let decoded: DecodedIdToken;
  try {
    decoded = await adminAuth.verifyIdToken(token);
  } catch (error) {
    console.error('Error verifying Firebase ID token:', error);
    res.status(401).json({
      error: 'Session Google expirée ou invalide. Veuillez vous reconnecter.',
      code: 'SESSION_EXPIRED',
    });
    return;
  }

  const allowed = await isAuthorizedAdminToken(decoded);
  if (!allowed) {
    console.warn(
      `Blocked unauthorized admin access attempt from ${decoded.email ?? decoded.uid} (provider: ${decoded.firebase?.sign_in_provider ?? 'unknown'})`,
    );
    res.status(403).json({
      error:
        'Accès verrouillé : ce compte Google n’est pas autorisé à accéder à l’espace administrateur de l’application.',
      code: 'ADMIN_FORBIDDEN',
    });
    return;
  }

  req.user = decoded;
  next();
};

export const requireAuth = requireAdmin;
