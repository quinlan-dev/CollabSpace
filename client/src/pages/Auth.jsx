import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { api, setSession } from "../api.js";

export default function Auth({ mode }) {
  const isLogin = mode === "login";
  const navigate = useNavigate();
  const [form, setForm] = useState({ name: "", email: "", password: "" });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const update = (key) => (e) => setForm({ ...form, [key]: e.target.value });

  async function submit(e) {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      const body = isLogin
        ? { email: form.email, password: form.password }
        : form;
      const res = await api(`/auth/${isLogin ? "login" : "register"}`, {
        method: "POST",
        body: JSON.stringify(body),
      });
      setSession(res.token, res.user);
      navigate("/app");
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="auth-page">
      <div className="blob blob-a" aria-hidden="true" />
      <div className="auth-card">
        <Link to="/" className="brand auth-brand">
          <span className="brand-mark" /> CollabSpace
        </Link>
        <h1>{isLogin ? "Welcome back" : "Create your workspace"}</h1>
        <p className="auth-sub">
          {isLogin
            ? "Sign in to get back to your documents."
            : "Free forever for personal use. No card, no trial clock."}
        </p>

        <form onSubmit={submit}>
          {!isLogin && (
            <label>
              Name
              <input value={form.name} onChange={update("name")} placeholder="Ada Lovelace" required />
            </label>
          )}
          <label>
            Email
            <input type="email" value={form.email} onChange={update("email")} placeholder="you@example.com" required />
          </label>
          <label>
            Password
            <input
              type="password"
              value={form.password}
              onChange={update("password")}
              placeholder={isLogin ? "Your password" : "At least 8 characters"}
              minLength={isLogin ? undefined : 8}
              required
            />
          </label>

          {error && <p className="form-error">{error}</p>}

          <button className="btn btn-primary btn-block" disabled={busy}>
            {busy ? "One moment..." : isLogin ? "Sign in" : "Create account"}
          </button>
        </form>

        <p className="auth-switch">
          {isLogin ? (
            <>New here? <Link to="/register">Create an account</Link></>
          ) : (
            <>Already have an account? <Link to="/login">Sign in</Link></>
          )}
        </p>
      </div>
    </div>
  );
}
