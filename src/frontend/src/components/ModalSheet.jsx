import { useLayoutEffect, useRef } from "react";

// The native top layer contains focus, makes the page inert and restores the
// invoker when the sheet closes, including when its React parent unmounts.
export default function ModalSheet({ onDismiss, dismissOutside = false, className = "", children, ...props }) {
  const ref = useRef(null);
  const pressedOutside = useRef(false);

  useLayoutEffect(() => {
    const element = ref.current;
    element.showModal();
    return () => element.close();
  }, []);

  function outside(event) {
    const { left, right, top, bottom } = ref.current.getBoundingClientRect();
    return event.clientX < left || event.clientX > right || event.clientY < top || event.clientY > bottom;
  }

  return (
    <dialog
      {...props}
      ref={ref}
      role="dialog"
      aria-modal="true"
      className={`sr-dialog ${className}`}
      onCancel={(event) => { event.preventDefault(); onDismiss(); }}
      onPointerDown={(event) => { pressedOutside.current = dismissOutside && outside(event); }}
      onPointerUp={(event) => {
        if (pressedOutside.current && outside(event)) onDismiss();
        pressedOutside.current = false;
      }}
    >
      {children}
    </dialog>
  );
}
