// VehicleHub/VehicleHub/src/pages/public/AppLoginPage.jsx
// /app-login#token=...  — "Open VehicleHub" in the Motor Konnect app lands here.
// The token works once for 2 minutes (server: utils/appWebLogin.js). It is read from after "#",
// removed from the address bar straight away, and exchanged for a normal website session.
import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Helmet } from 'react-helmet-async';
import { Loader2, AlertCircle } from 'lucide-react';
import toast from 'react-hot-toast';
import { useAuth } from '../../context/AuthContext.jsx';
import { openSellerArea } from '../../utils/sellerStatus.js';

const apiBase = () => {
    const raw = (import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000').replace(/\/$/, '');
    return raw.endsWith('/api') ? raw : `${raw}/api`;
};

export const AppLoginPage = () => {
    const { completeAuth } = useAuth();
    const navigate = useNavigate();
    const [token] = useState(() => new URLSearchParams(window.location.hash.slice(1)).get('token'));
    const [error, setError] = useState(token ? '' : 'This link is not complete. Open VehicleHub from the Motor Konnect app again.');
    const started = useRef(false); // React dev mode runs effects twice; the token works only once

    useEffect(() => {
        window.history.replaceState(null, '', '/app-login'); // don't leave the token in the address bar
        if (started.current || !token) return;
        started.current = true;
        (async () => {
            try {
                const res = await fetch(`${apiBase()}/auth/app-login`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ token }),
                });
                const body = await res.json().catch(() => ({}));
                if (!res.ok) throw new Error(body?.message || 'Could not sign you in.');
                const signedIn = completeAuth(body.data.user, body.data.accessToken);
                if (!body.data.user.hasPassword) {
                    toast('To sign in here without the app, add your email in Settings, then use "Forgot password" to set a password.', { duration: 9000 });
                }
                await openSellerArea({ navigate, user: signedIn, completeAuth });
            } catch (err) {
                setError(err.message === 'Failed to fetch' ? "Can't reach VehicleHub. Please try again." : err.message);
            }
        })();
    }, [token, completeAuth, navigate]);

    return (
        <div className="flex min-h-[60vh] items-center justify-center px-4 py-16">
            <Helmet><title>Signing in | VehicleHub</title></Helmet>
            {error ? (
                <div className="max-w-md rounded-3xl bg-white p-8 text-center shadow-xl shadow-slate-900/5">
                    <AlertCircle size={28} className="mx-auto text-red-500" />
                    <h1 className="mt-3 text-lg font-bold text-slate-900">Couldn't sign you in</h1>
                    <p className="mt-1 text-sm text-slate-500">{error}</p>
                    <Link to="/login" className="mt-5 inline-block rounded-xl bg-[#001f3f] px-5 py-2.5 text-sm font-bold text-white">
                        Sign in with a password
                    </Link>
                </div>
            ) : (
                <p className="flex items-center gap-2 text-sm font-medium text-slate-600">
                    <Loader2 className="h-5 w-5 animate-spin text-[#001f3f]" /> Signing you in…
                </p>
            )}
        </div>
    );
};

export default AppLoginPage;
