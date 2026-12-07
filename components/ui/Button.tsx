import { cn } from "@/lib/utils";

// ComponentProps (not ...WithoutRef): in React 19 `ref` is a normal prop, so it
// reaches the <button> through ...props. Radix `asChild` (see dialog.tsx) relies on that.
export type ButtonProps = React.ComponentProps<"button"> & {
  variant?: "primary" | "secondary" | "outline";
  size?: "sm" | "md" | "lg";
};

const baseStyles =
  "inline-flex items-center justify-center font-bold rounded-2xl transition-all duration-100 active:translate-y-1 active:shadow-[2px_2px_0px_0px_#1A1A1A] cursor-pointer";

const variantStyles = {
  primary:
    "bg-primary text-secondary shadow-[4px_4px_0px_0px_#1A1A1A] hover:brightness-95",
  secondary:
    "bg-secondary text-white shadow-[4px_4px_0px_0px_#374151] hover:brightness-110 active:shadow-[2px_2px_0px_0px_#374151]",
  outline:
    "border-2 border-secondary text-secondary shadow-[4px_4px_0px_0px_#1A1A1A] hover:bg-neutral-100",
};

const sizeStyles = {
  sm: "px-6 py-2 text-sm",
  md: "px-8 py-3 text-base",
  lg: "px-10 py-5 text-lg",
};

export function Button({
  variant = "primary",
  size = "md",
  type = "button", // a <button> in a form submits it by default; opt in with type="submit"
  className,
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      className={cn(baseStyles, variantStyles[variant], sizeStyles[size], className)}
      {...props}
    />
  );
}
