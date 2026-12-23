"use client";
import { useRef, useState } from "react";
import { site } from "@/data/site";
import { Mail } from "@/components/Icons";

// Browser dalam app (WhatsApp, TikTok, Instagram...) selalu sekat link mailto:,
// jadi tunjuk alamat dengan butang salin, bukan terus buka app emel.
export default function EmailLink() {
  const dialog = useRef<HTMLDialogElement>(null);
  const address = useRef<HTMLParagraphElement>(null);
  const [status, setStatus] = useState<"idle" | "copied" | "manual">("idle");
  const email = site.contact.email;
  const mailto = `mailto:${email}`;

  function selectAddress() {
    const selection = window.getSelection();
    if (address.current && selection) selection.selectAllChildren(address.current);
  }

  async function copy() {
    let ok = false;
    try {
      await navigator.clipboard.writeText(email);
      ok = true;
    } catch {
      // Sesetengah browser dalam app tiada clipboard API
      selectAddress();
      try {
        ok = document.execCommand("copy");
      } catch {}
    }
    setStatus(ok ? "copied" : "manual");
  }

  return (
    <>
      <a
        href={mailto}
        aria-label="Email"
        aria-haspopup="dialog"
        onClick={(e) => {
          if (!dialog.current?.showModal) return;
          e.preventDefault();
          setStatus("idle");
          dialog.current.showModal();
        }}
      >
        <Mail />
      </a>
      <dialog
        ref={dialog}
        className="email-pop"
        aria-label="Email DARL"
        onClick={(e) => { if (e.target === e.currentTarget) e.currentTarget.close(); }}
      >
        <div className="email-pop-inner">
          <button type="button" className="email-pop-close" aria-label="Close" onClick={() => dialog.current?.close()}>×</button>
          <h2 className="email-pop-title">Email us</h2>
          <p ref={address} className="email-pop-address">{email}</p>
          <button type="button" className="btn btn-pink" onClick={copy}>{status === "copied" ? "Copied!" : "Copy email"}</button>
          <a href={mailto} className="btn btn-ghost">Open mail app</a>
          <p className="email-pop-note" role="status">
            {status === "manual"
              ? "Press and hold the address above to copy it."
              : "If the mail app doesn't open, copy the address instead."}
          </p>
        </div>
      </dialog>
    </>
  );
}
