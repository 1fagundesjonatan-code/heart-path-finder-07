import { Link } from "@tanstack/react-router";

export function Logo() {
  return (
    <Link
      to="/"
      className="focus-ring flex min-h-11 shrink-0 items-center whitespace-nowrap rounded-md text-[17px] font-semibold leading-none tracking-[-0.03em]"
      aria-label="The Self Map, início"
    >
      The Self Map
    </Link>
  );
}
