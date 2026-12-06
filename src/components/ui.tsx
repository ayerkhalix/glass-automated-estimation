"use client";

import { useEffect, useRef, type ReactNode } from "react";
import Image from "next/image";
import { X } from "lucide-react";

export function Mark({ className = "brand-mark" }: { className?: string }) {
  return <Image src="/brand/manalo-glass-logo.png" alt="" width={519} height={342} className={className} loading="eager" unoptimized/>;
}

export function Dialog({ title, children, onClose, className = "" }: { title: string; children: ReactNode; onClose: () => void; className?: string }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    return () => element?.close();
  }, []);
  return <dialog ref={dialog} className={`app-dialog ${className}`} aria-label={title} onCancel={onClose}>
    <header className="dialog-heading"><h2>{title}</h2><button type="button" className="btn btn-ghost icon-btn" aria-label="Close dialog" onClick={onClose}><X size={18}/></button></header>
    {children}
  </dialog>;
}

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return <label className="field"><span>{label}</span>{children}</label>;
}

export function PageHeading({ title, description, children }: { title: string; description?: string; children?: ReactNode }) {
  return <header className="page-heading"><div><h1>{title}</h1>{description && <p>{description}</p>}</div>{children && <div className="action-row">{children}</div>}</header>;
}
