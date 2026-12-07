"use client";

// A submit button that asks for native confirmation before letting the form's
// (server-action) submit go through. For destructive admin actions like delete.
export function ConfirmButton({
  children,
  message,
  className = "",
}: {
  children: React.ReactNode;
  message: string;
  className?: string;
}) {
  return (
    <button
      type="submit"
      className={className}
      onClick={(e) => {
        if (!window.confirm(message)) e.preventDefault();
      }}
    >
      {children}
    </button>
  );
}
