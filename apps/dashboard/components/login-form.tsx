"use client";

import { useState } from "react";
import { Eye, EyeSlash, SignIn, Storefront, UserPlus } from "@phosphor-icons/react";
import { signIn, signInDemo, signInWithGoogle, signUp } from "../app/login/actions";

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function GoogleMark() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.745 12.27c0-.79-.07-1.54-.19-2.27h-11.3v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
      />
      <path
        fill="#34A853"
        d="M12.255 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96h-3.98v3.09C3.515 21.3 7.565 24 12.255 24z"
      />
      <path
        fill="#FBBC05"
        d="M5.525 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62h-3.98a11.86 11.86 0 000 10.76l3.98-3.09z"
      />
      <path
        fill="#EA4335"
        d="M12.255 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C18.205 1.19 15.495 0 12.255 0c-4.69 0-8.74 2.7-10.71 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
      />
    </svg>
  );
}

export function LoginForm({
  initialMode = "signin",
  serverError,
  serverNotice,
  supabaseConfigured,
  isDev,
}: {
  initialMode?: "signin" | "signup";
  serverError?: string;
  serverNotice?: string;
  supabaseConfigured: boolean;
  isDev: boolean;
}) {
  const [mode, setMode] = useState<"signin" | "signup">(initialMode);
  const [fullName, setFullName] = useState("");
  const [organizationName, setOrganizationName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [clientError, setClientError] = useState("");

  // Local dev Google account selector (when Supabase OAuth is not yet configured locally)
  const [googlePickerOpen, setGooglePickerOpen] = useState(false);
  const [googleEmail, setGoogleEmail] = useState("");
  const [googleName, setGoogleName] = useState("");
  const [googleOrg, setGoogleOrg] = useState("");

  const serverMessage =
    serverError === "credentials"
      ? "Email or password is incorrect. Check both fields and try again."
      : serverError === "exists"
        ? "An account with this email already exists. Switch to Sign in."
        : serverError === "invalid_signup"
          ? "Complete every field and use a password of at least 8 characters."
          : serverError === "signup_failed"
            ? "Account creation failed. Verify your email address and try again."
            : serverError === "oauth_failed"
              ? "Google sign in could not complete. Try again."
              : serverError === "invalid_google"
                ? "Enter a valid Google email address to continue."
                : serverError === "membership"
                  ? "Your account is not assigned to an active organization."
                  : serverError === "configuration"
                    ? "Workspace authentication is not configured on this server."
                    : "";

  const noticeMessage =
    serverNotice === "check_email"
      ? "Account created. Check your inbox to confirm your email address, then sign in."
      : "";

  function validateSignIn(event: React.FormEvent<HTMLFormElement>) {
    if (!emailPattern.test(email.trim())) {
      event.preventDefault();
      setClientError("Enter a valid email address.");
      return;
    }
    if (!password) {
      event.preventDefault();
      setClientError("Enter your password.");
      return;
    }
    setClientError("");
  }

  function validateSignUp(event: React.FormEvent<HTMLFormElement>) {
    if (!fullName.trim()) {
      event.preventDefault();
      setClientError("Enter your full name.");
      return;
    }
    if (!organizationName.trim()) {
      event.preventDefault();
      setClientError("Enter your business or website name.");
      return;
    }
    if (!emailPattern.test(email.trim())) {
      event.preventDefault();
      setClientError("Enter a valid email address.");
      return;
    }
    if (password.length < 8) {
      event.preventDefault();
      setClientError("Password must be at least 8 characters long.");
      return;
    }
    setClientError("");
  }

  function validateLocalGoogle(event: React.FormEvent<HTMLFormElement>) {
    if (!emailPattern.test(googleEmail.trim())) {
      event.preventDefault();
      setClientError("Enter a valid Google email address.");
      return;
    }
    setClientError("");
  }

  return (
    <div className="grid gap-6">
      {/* Mode switcher — outer rounded-xl (12px) p-1 -> inner buttons rounded-lg (8px) */}
      <div
        role="tablist"
        aria-label="Authentication mode"
        className="grid grid-cols-2 gap-1 rounded-xl border border-[#313131] bg-[#1F1F1F] p-1"
      >
        <button
          type="button"
          role="tab"
          aria-selected={mode === "signin"}
          onClick={() => {
            setMode("signin");
            setClientError("");
          }}
          className={`button-sm rounded-lg py-2 transition-colors duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.98] ${
            mode === "signin"
              ? "bg-[#E8C547] text-[#000000]"
              : "text-[#A1A1AA] hover:bg-[#272727] hover:text-[#FFFFFF]"
          }`}
        >
          Sign in
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mode === "signup"}
          onClick={() => {
            setMode("signup");
            setClientError("");
          }}
          className={`button-sm rounded-lg py-2 transition-colors duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.98] ${
            mode === "signup"
              ? "bg-[#E8C547] text-[#000000]"
              : "text-[#A1A1AA] hover:bg-[#272727] hover:text-[#FFFFFF]"
          }`}
        >
          Create account
        </button>
      </div>

      {noticeMessage ? (
        <p role="status" className="body-6 rounded-xl border border-[#34D399]/40 bg-[#1F1F1F] p-3 text-[#34D399]">
          {noticeMessage}
        </p>
      ) : null}

      {/* Google OAuth button */}
      {supabaseConfigured ? (
        <form action={signInWithGoogle}>
          <button type="submit" className="btn-secondary button-sm w-full">
            <GoogleMark />
            Continue with Google
          </button>
        </form>
      ) : isDev ? (
        <div className="grid gap-3">
          <button
            type="button"
            onClick={() => {
              setGooglePickerOpen((current) => !current);
              setClientError("");
            }}
            aria-expanded={googlePickerOpen}
            className="btn-secondary button-sm w-full"
          >
            <GoogleMark />
            Continue with Google
          </button>

          {googlePickerOpen ? (
            <form
              action={signInWithGoogle}
              onSubmit={validateLocalGoogle}
              noValidate
              className="rounded-2xl border border-[#313131] bg-[#1F1F1F] p-4 grid gap-3"
            >
              <p className="caption-3 text-[#E8C547]">Local Google account sign in</p>
              <p className="caption-5 text-[#A1A1AA]">
                Supabase Google OAuth keys are not set yet. Enter any Google email below to create or open an
                isolated workspace locally.
              </p>
              <div className="grid gap-2">
                <label htmlFor="google-email" className="caption-4 text-[#A1A1AA]">
                  Google email
                </label>
                <input
                  id="google-email"
                  name="email"
                  type="email"
                  required
                  value={googleEmail}
                  onChange={(event) => setGoogleEmail(event.target.value)}
                  placeholder="founder@mystore.com"
                  className="field-input body-6"
                />
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="grid gap-2">
                  <label htmlFor="google-name" className="caption-4 text-[#A1A1AA]">
                    Your name
                  </label>
                  <input
                    id="google-name"
                    name="fullName"
                    type="text"
                    value={googleName}
                    onChange={(event) => setGoogleName(event.target.value)}
                    placeholder="Farhana"
                    className="field-input body-6"
                  />
                </div>
                <div className="grid gap-2">
                  <label htmlFor="google-org" className="caption-4 text-[#A1A1AA]">
                    Business name
                  </label>
                  <input
                    id="google-org"
                    name="organizationName"
                    type="text"
                    value={googleOrg}
                    onChange={(event) => setGoogleOrg(event.target.value)}
                    placeholder="Noor Boutique"
                    className="field-input body-6"
                  />
                </div>
              </div>
              <button type="submit" className="btn-primary button-sm w-full">
                Continue as Google user
              </button>
            </form>
          ) : null}
        </div>
      ) : null}

      {/* Divider */}
      <div className="flex items-center gap-3" aria-hidden="true">
        <span className="h-px flex-1 bg-[#313131]" />
        <span className="caption-5 uppercase tracking-wider text-[#71717a]">Or with email</span>
        <span className="h-px flex-1 bg-[#313131]" />
      </div>

      {/* Email form */}
      {mode === "signin" ? (
        <form action={signIn} onSubmit={validateSignIn} noValidate className="grid gap-4">
          <div className="grid gap-2">
            <label htmlFor="email" className="caption-4 text-[#A1A1AA]">
              Email address
            </label>
            <input
              id="email"
              name="email"
              type="email"
              autoComplete="email"
              required
              maxLength={254}
              value={email}
              onChange={(event) => {
                setEmail(event.target.value);
                if (clientError) setClientError("");
              }}
              placeholder="you@store.example"
              className="field-input body-6"
            />
          </div>

          <div className="grid gap-2">
            <label htmlFor="password" className="caption-4 text-[#A1A1AA]">
              Password
            </label>
            <div className="relative">
              <input
                id="password"
                name="password"
                type={showPassword ? "text" : "password"}
                autoComplete="current-password"
                required
                maxLength={1024}
                value={password}
                onChange={(event) => {
                  setPassword(event.target.value);
                  if (clientError) setClientError("");
                }}
                placeholder="Enter your password"
                className="field-input body-6 pr-10"
              />
              <button
                type="button"
                onClick={() => setShowPassword((current) => !current)}
                aria-label={showPassword ? "Hide password" : "Show password"}
                className="absolute right-2 top-1/2 -translate-y-1/2 flex h-8 w-8 items-center justify-center rounded-md text-[#A1A1AA] hover:text-[#FFFFFF]"
              >
                {showPassword ? <EyeSlash size={16} aria-hidden="true" /> : <Eye size={16} aria-hidden="true" />}
              </button>
            </div>
          </div>

          {clientError || serverMessage ? (
            <p role="alert" className="caption-4 text-[#F87171]">
              {clientError || serverMessage}
            </p>
          ) : null}

          <button type="submit" className="btn-primary button-md w-full mt-1">
            <SignIn size={16} weight="bold" aria-hidden="true" />
            Sign in to workspace
          </button>
        </form>
      ) : (
        <form action={signUp} onSubmit={validateSignUp} noValidate className="grid gap-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="grid gap-2">
              <label htmlFor="full-name" className="caption-4 text-[#A1A1AA]">
                Your name
              </label>
              <input
                id="full-name"
                name="fullName"
                type="text"
                autoComplete="name"
                required
                maxLength={80}
                value={fullName}
                onChange={(event) => {
                  setFullName(event.target.value);
                  if (clientError) setClientError("");
                }}
                placeholder="Nadia Rahman"
                className="field-input body-6"
              />
            </div>

            <div className="grid gap-2">
              <label htmlFor="org-name" className="caption-4 text-[#A1A1AA]">
                Business name
              </label>
              <input
                id="org-name"
                name="organizationName"
                type="text"
                autoComplete="organization"
                required
                maxLength={80}
                value={organizationName}
                onChange={(event) => {
                  setOrganizationName(event.target.value);
                  if (clientError) setClientError("");
                }}
                placeholder="Nadia Crafts"
                className="field-input body-6"
              />
            </div>
          </div>

          <div className="grid gap-2">
            <label htmlFor="signup-email" className="caption-4 text-[#A1A1AA]">
              Work email
            </label>
            <input
              id="signup-email"
              name="email"
              type="email"
              autoComplete="email"
              required
              maxLength={254}
              value={email}
              onChange={(event) => {
                setEmail(event.target.value);
                if (clientError) setClientError("");
              }}
              placeholder="nadia@nadiacrafts.com"
              className="field-input body-6"
            />
          </div>

          <div className="grid gap-2">
            <label htmlFor="signup-password" className="caption-4 text-[#A1A1AA]">
              Password (minimum 8 characters)
            </label>
            <div className="relative">
              <input
                id="signup-password"
                name="password"
                type={showPassword ? "text" : "password"}
                autoComplete="new-password"
                required
                minLength={8}
                maxLength={1024}
                value={password}
                onChange={(event) => {
                  setPassword(event.target.value);
                  if (clientError) setClientError("");
                }}
                placeholder="Create a strong password"
                className="field-input body-6 pr-10"
              />
              <button
                type="button"
                onClick={() => setShowPassword((current) => !current)}
                aria-label={showPassword ? "Hide password" : "Show password"}
                className="absolute right-2 top-1/2 -translate-y-1/2 flex h-8 w-8 items-center justify-center rounded-md text-[#A1A1AA] hover:text-[#FFFFFF]"
              >
                {showPassword ? <EyeSlash size={16} aria-hidden="true" /> : <Eye size={16} aria-hidden="true" />}
              </button>
            </div>
          </div>

          {clientError || serverMessage ? (
            <p role="alert" className="caption-4 text-[#F87171]">
              {clientError || serverMessage}
            </p>
          ) : null}

          <button type="submit" className="btn-primary button-md w-full mt-1">
            <UserPlus size={16} weight="bold" aria-hidden="true" />
            Create isolated workspace
          </button>
        </form>
      )}

      {/* Local dev quick demo option */}
      {isDev ? (
        <div className="rounded-2xl border border-[#313131] bg-[#131209] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <p className="caption-3 text-[#E8C547]">Reference demo store</p>
            <p className="caption-5 mt-1 text-[#A1A1AA]">
              Or explore the seeded Dhaka Threads store workspace.
            </p>
          </div>
          <form action={signInDemo}>
            <button type="submit" className="btn-secondary button-xsm shrink-0">
              <Storefront size={14} weight="regular" aria-hidden="true" />
              Open demo store
            </button>
          </form>
        </div>
      ) : null}
    </div>
  );
}
