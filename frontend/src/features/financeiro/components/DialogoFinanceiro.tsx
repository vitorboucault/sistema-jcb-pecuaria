import { useEffect, useRef, type ReactNode } from 'react';
interface Props { titulo: string; aberto: boolean; ocupado?: boolean; onClose: () => void; children: ReactNode }
export const DialogoFinanceiro = ({ titulo, aberto, ocupado = false, onClose, children }: Props) => {
    const ref = useRef<HTMLDivElement>(null);
    useEffect(() => {
        if (!aberto) return;
        const anterior = document.activeElement;
        const overflow = document.body.style.overflow; document.body.style.overflow = 'hidden';
        ref.current?.focus();
        return () => { document.body.style.overflow = overflow; if (anterior instanceof HTMLElement) anterior.focus(); };
    }, [aberto]);
    if (!aberto) return null;
    return <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-3 sm:p-6">
        <div ref={ref} tabIndex={-1} role="dialog" aria-modal="true" aria-label={titulo}
            className="max-h-[calc(100dvh-1.5rem)] w-full max-w-3xl overflow-y-auto rounded-2xl border border-stone-700 bg-stone-900 p-5 text-stone-100 shadow-xl sm:p-7"
            onKeyDown={(e) => {
                if (e.key === 'Escape') { e.preventDefault(); if (!ocupado) onClose(); }
                if (e.key === 'Tab') {
                    const itens = ref.current?.querySelectorAll<HTMLElement>(':is(button,input,select,textarea,[tabindex="0"]):not(:disabled)');
                    if (!itens?.length) { e.preventDefault(); return; }
                    if (e.shiftKey && (document.activeElement === itens[0] || document.activeElement === ref.current)) { e.preventDefault(); itens[itens.length - 1].focus(); }
                    else if (!e.shiftKey && (document.activeElement === itens[itens.length - 1] || document.activeElement === ref.current)) { e.preventDefault(); itens[0].focus(); }
                }
            }}>
            <div className="mb-5 flex items-center justify-between gap-3"><h2 className="text-xl font-bold">{titulo}</h2>
                <button type="button" className="rounded border border-stone-700 p-2 disabled:opacity-40" disabled={ocupado} onClick={onClose}>Fechar</button></div>
            {children}
        </div>
    </div>;
};
