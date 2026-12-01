import * as React from 'react';
import * as RadixDialog from '@radix-ui/react-dialog';
import * as RadixSelect from '@radix-ui/react-select';
import * as RadixDropdown from '@radix-ui/react-dropdown-menu';
import * as RadixTabs from '@radix-ui/react-tabs';
import * as RadixCheckbox from '@radix-ui/react-checkbox';
import * as RadixSwitch from '@radix-ui/react-switch';
import * as RadixPopover from '@radix-ui/react-popover';
import * as RadixTooltip from '@radix-ui/react-tooltip';
import * as RadixLabel from '@radix-ui/react-label';
import * as RadixSeparator from '@radix-ui/react-separator';
import { Slot } from '@radix-ui/react-slot';
import { Check, ChevronDown, ChevronLeft, ChevronRight, X, Search, Loader2, PanelLeftClose, PanelLeft } from 'lucide-react';
import { cn } from '../../lib/utils';
export { cn };

/* ------------------------------------------------------------------ */
/* Layout */
/* ------------------------------------------------------------------ */

export const Root = ({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) => (
  <div className={cn('flex min-h-screen flex-col', className)} {...props} />
);

/* ------------------------------------------------------------------ */
/* Typography */
/* ------------------------------------------------------------------ */

export const PageTitle = ({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) => (
  <h1 className={cn('text-[28px] font-bold tracking-tight text-primary-900', className)} {...props} />
);

export const PageDescription = ({ className, ...props }: React.HTMLAttributes<HTMLParagraphElement>) => (
  <p className={cn('text-sm text-muted-foreground', className)} {...props} />
);

export const SectionTitle = ({ className, ...props }: React.HTMLAttributes<HTMLParagraphElement>) => (
  <h2 className={cn('text-xl font-semibold text-primary-900', className)} {...props} />
);

/* ------------------------------------------------------------------ */
/* Buttons */
/* ------------------------------------------------------------------ */

export type ButtonVariant = 'default' | 'secondary' | 'outline' | 'ghost' | 'destructive' | 'success';

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: 'sm' | 'md' | 'lg';
  loading?: boolean;
}

export function Button({ variant = 'default', size = 'md', loading, className, asChild, disabled, children, ...props }: ButtonProps & { asChild?: boolean }) {
  const Tag: any = asChild ? Slot : 'button';
  const base =
    'inline-flex items-center gap-2 rounded-lg font-medium transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/60 disabled:opacity-50 disabled:pointer-events-none active:scale-[0.985]';
  const sizes: Record<string, string> = {
    sm: 'px-2.5 py-1.5 text-xs',
    md: 'px-3.5 py-2 text-sm',
    lg: 'px-5 py-2.5 text-sm',
  };
  const variants: Record<ButtonVariant, string> = {
    default: 'bg-primary-900 text-white shadow-soft hover:bg-primary-800 hover:shadow-card',
    secondary: 'bg-secondary text-white hover:bg-secondary-700',
    outline:
      'border border-border text-foreground bg-white hover:bg-accent hover:border-primary-600 active:scale-[0.985]',
    ghost: 'text-foreground hover:bg-muted/80',
    destructive: 'bg-danger text-white hover:bg-danger-700',
    success: 'bg-success text-white hover:bg-success-700',
  };
  const content = loading ? (
    <>
      <Loader2 className="h-4 w-4 animate-spin" />
      {children}
    </>
  ) : (
    children
  );
  return (
    <Tag
      type="button"
      className={cn(base, sizes[size], variants[variant], className)}
      disabled={disabled || loading}
      {...props}
    >
      {content}
    </Tag>
  );
}

export function IconButton({ className, ...props }: React.ButtonHTMLAttributes<HTMLButtonElement> & { 'aria-label': string }) {
  return (
    <button
      type="button"
      className={cn(
        'inline-flex items-center justify-center rounded-lg p-2 text-muted-foreground hover:bg-muted/80 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/60',
        className,
      )}
      {...props}
    />
  );
}

/* ------------------------------------------------------------------ */
/* Inputs */
/* ------------------------------------------------------------------ */

export type InputProps = React.InputHTMLAttributes<HTMLInputElement> & { addon?: React.ReactNode };

export function Input({ className, addon, type = 'text', ...props }: InputProps) {
  if (addon) {
    return (
      <div className="relative">
        <Input className={className} type={type} {...props} />
        <span className="pointer-events-none absolute right-2.5 top-1/2 flex -translate-y-1/2 items-center gap-1 text-sm text-muted-foreground">
          {addon}
        </span>
      </div>
    );
  }
  return (
    <input
      type={type}
      className={cn(
        'w-full rounded-lg border border-border bg-card px-3 py-2 text-sm text-foreground shadow-soft placeholder:text-muted-foreground focus:border-primary-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-600/40 disabled:cursor-not-allowed disabled:bg-muted/60',
        className,
      )}
      {...props}
    />
  );
}

export function TextArea({ className, ...props }: React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <textarea
      className={cn(
        'w-full rounded-lg border border-border bg-card px-3 py-2 text-sm text-foreground shadow-soft focus:border-primary-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-600/40 disabled:bg-muted/60',
        className,
      )}
      {...props}
    />
  );
}

export function Label({ className, ...props }: React.ComponentPropsWithoutRef<typeof RadixLabel.Root>) {
  return <RadixLabel.Root className={cn('text-sm font-medium text-foreground', className)} {...props} />;
}

export function Select({ ...props }: React.ComponentProps<typeof RadixSelect.Root>) {
  return <RadixSelect.Root {...props} />;
}

export function SelectTrigger({ className, children, ...props }: React.ComponentPropsWithoutRef<typeof RadixSelect.Trigger>) {
  return (
    <RadixSelect.Trigger
      className={cn(
        'inline-flex w-full items-center justify-between gap-2 rounded-lg border border-border bg-card px-3 py-2 text-sm text-foreground shadow-soft focus:border-primary-600 focus:ring-2 focus:ring-primary-600/40 hover:border-primary-500 [&>span]:truncate',
        className,
      )}
      {...props}
    >
      {children}
      <RadixSelect.Icon asChild>
        <ChevronDown className="h-4 w-4 text-muted-foreground" />
      </RadixSelect.Icon>
    </RadixSelect.Trigger>
  );
}

export function SelectContent(props: React.ComponentPropsWithoutRef<typeof RadixSelect.Content>) {
  return (
    <RadixSelect.Portal>
      <RadixSelect.Content className="z-50 overflow-hidden rounded-xl border border-border bg-white shadow-card" {...props}>
        <RadixSelect.Viewport className="p-1.5 max-h-60 overflow-auto">{props.children}</RadixSelect.Viewport>
      </RadixSelect.Content>
    </RadixSelect.Portal>
  );
}

export function SelectItem({ className, children, ...props }: React.ComponentPropsWithoutRef<typeof RadixSelect.Item>) {
  return (
    <RadixSelect.Item
      className={cn(
        'relative flex cursor-pointer select-none items-center rounded-lg px-3 py-2 text-sm text-foreground outline-none data-[highlighted]:bg-primary-900 data-[highlighted]:text-white',
        className,
      )}
      {...props}
    >
      <RadixSelect.ItemIndicator className="absolute right-2 flex items-center">
        <Check className="h-4 w-4 text-white" />
      </RadixSelect.ItemIndicator>
      <RadixSelect.ItemText>{children}</RadixSelect.ItemText>
    </RadixSelect.Item>
  );
}

export function Checkbox({ className, ...props }: React.ComponentPropsWithoutRef<typeof RadixCheckbox.Root>) {
  return (
    <RadixCheckbox.Root
      className={cn(
        'peer h-4.5 w-4.5 shrink-0 cursor-pointer rounded border border-input bg-card text-primary-900 shadow-soft focus:ring-2 focus:ring-primary-600/40',
        className,
      )}
      {...props}
    >
      <RadixCheckbox.Indicator className="text-primary-900">
        <Check className="h-3 w-3" />
      </RadixCheckbox.Indicator>
    </RadixCheckbox.Root>
  );
}

export function Switch({ className, ...props }: React.ComponentPropsWithoutRef<typeof RadixSwitch.Root>) {
  return (
    <RadixSwitch.Root
      className={cn('peer inline-flex h-[22px] w-[42px] shrink-0 cursor-pointer items-center rounded-full border-2 transition-colors focus:ring-2 focus:ring-primary-600/40', className)}
      {...props}
    >
      <RadixSwitch.Thumb className="pointer-events-none block h-[16px] w-[16px] rounded-full bg-white shadow-soft transition-all data-[state=checked]:bg-white data-[state=checked]:translate-x-[20px]" />
    </RadixSwitch.Root>
  );
}

/* ------------------------------------------------------------------ */
/* Cards */
/* ------------------------------------------------------------------ */

export function Card({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        'rounded-2xl border border-border bg-card shadow-card transition-shadow hover:shadow-card-hover',
        className,
      )}
      {...props}
    />
  );
}

export function StatCard({
  title,
  value,
  subtext,
  icon: Icon,
  variant = 'primary',
}: {
  title: string;
  value: string | number;
  subtext?: string;
  icon?: React.ComponentType<React.SVGProps<SVGSVGElement>>;
  variant?: 'primary' | 'success' | 'warning' | 'danger' | 'info';
  className?: string;
}) {
  const tone = {
    primary: 'text-primary-900',
    success: 'text-success-700',
    warning: 'text-warning-600',
    danger: 'text-danger-600',
    info: 'text-secondary',
  }[variant];
  const dot = {
    primary: 'bg-primary-900',
    success: 'bg-success-600',
    warning: 'bg-warning-600',
    danger: 'bg-danger-600',
    info: 'bg-secondary',
  }[variant];
  return (
    <Card className="px-5 py-4">
      <div className="flex items-center justify-between">
        <div>
          <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{title}</p>
          <p className="mt-1 text-2xl font-bold text-primary-900">{value}</p>
        </div>
        {Icon && <Icon className={cn('h-9 w-9', tone)} />}
      </div>
      {subtext ? <p className={cn('mt-2 text-xs', tone)}>{subtext}</p> : null}
      <div className={cn('mt-3 h-1 w-12 rounded-full', dot)} />
    </Card>
  );
}

export function Badge({ children, variant = 'info', className }: { children?: React.ReactNode; variant?: 'info' | 'success' | 'warning' | 'danger'; className?: string }) {
  const map = {
    info: 'bg-primary-900/10 text-primary-900 border-primary-900/20',
    success: 'bg-success/10 text-success-700 border-success/20',
    warning: 'bg-warning/10 text-warning-600 border-warning/20',
    danger: 'bg-danger/10 text-danger-700 border-danger/20',
  };
  return (
    <span className={cn('inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium', map[variant], className)}>
      {children}
    </span>
  );
}

/* ------------------------------------------------------------------ */
/* Tables */
/* ------------------------------------------------------------------ */

export function TableRoot({ className, ...props }: React.HTMLAttributes<HTMLTableElement>) {
  return (
    <table className={cn('w-full text-left text-sm', className)} {...props} />
  );
}

export const TableHead = ({ className, ...props }: React.HTMLAttributes<HTMLTableSectionElement>) => (
  <thead className={cn('border-b border-border bg-muted/60 text-left', className)} {...props} />
);
export const TableHeaderCell = ({ className, children, ...props }: React.ThHTMLAttributes<HTMLTableCellElement>) => (
  <th className={cn('whitespace-nowrap px-4 py-3 text-xs font-semibold uppercase tracking-wide text-muted-foreground', className)} {...props}>
    {children}
  </th>
);
export const TableBody = ({ className, ...props }: React.HTMLAttributes<HTMLTableSectionElement>) => (
  <tbody className={className} {...props} />
);
export const TableRow = ({ className, highlight, ...props }: React.HTMLAttributes<HTMLTableRowElement> & { highlight?: boolean }) => (
  <tr className={cn('border-b border-border transition-colors last:border-b-0 hover:bg-muted/50', highlight && 'bg-primary-900/5', className)} {...props} />
);
export const TableCell = ({ className, ...props }: React.TdHTMLAttributes<HTMLTableCellElement>) => (
  <td className={cn('whitespace-nowrap px-4 py-3.5', className)} {...props} />
);

export const EmptyState = ({ title, description, icon: Icon = Search, children }: { title: string; description?: string; icon?: React.ComponentType<React.SVGProps<SVGSVGElement>>; children?: React.ReactNode }) => (
  <div className="flex flex-col items-center justify-center gap-3 rounded-2xl border border-dashed border-border bg-muted/40 px-6 py-14 text-center">
    <Icon className="h-10 w-10 text-muted-foreground" />
    <p className="font-semibold text-foreground">{title}</p>
    {description ? <p className="text-sm text-muted-foreground">{description}</p> : null}
    {children}
  </div>
);

/* ------------------------------------------------------------------ */
/* Dialogs */
/* ------------------------------------------------------------------ */

export function Dialog({ ...props }: React.ComponentProps<typeof RadixDialog.Root>) {
  return <RadixDialog.Root {...props} />;
}
export { RadixDialog as DialogPrimitive };
export const DialogTrigger = RadixDialog.Trigger;
export const DialogClose = RadixDialog.Close;
export function DialogContent({ ...props }: React.ComponentPropsWithoutRef<typeof RadixDialog.Content>) {
  const { className, ...rest } = props as { className?: string } & React.ComponentPropsWithoutRef<typeof RadixDialog.Content>;
  return (
    <RadixDialog.Portal>
      <RadixDialog.Overlay className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-sm data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0" />
      <RadixDialog.Content
        className={cn('fixed left-1/2 top-1/2 z-50 w-full max-w-2xl -translate-x-1/2 -translate-y-1/2 rounded-2xl border border-border bg-white p-0 shadow-card data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=open]:fade-in-0 data-[state=closed]:fade-out-0 data-[state=open]:slide-in-from-right data-[state=open]:slide-in-from-left', className)}
      >
        {props.children}
        <RadixDialog.Close className="absolute right-4 top-4 rounded-lg p-1 text-muted-foreground hover:bg-muted">
          <X className="h-4 w-4" />
          <span className="sr-only">Close</span>
        </RadixDialog.Close>
      </RadixDialog.Content>
    </RadixDialog.Portal>
  );
}
export const DialogTitle = RadixDialog.Title;
export const DialogDescription = RadixDialog.Description;
export function DialogBody({ className, children, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={cn('space-y-4 px-6 py-6', className)} {...props}>
      {children}
    </div>
  );
}
export function DialogFooter({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn('flex justify-end gap-3 border-t border-border bg-muted/30 px-6 py-4', className)} {...props} />;
}

export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel = 'Confirm',
  confirmVariant = 'destructive',
  onConfirm,
  disabled = false,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: string;
  confirmLabel?: string;
  confirmVariant?: 'destructive' | 'default';
  onConfirm: () => void;
  disabled?: boolean;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogBody>
          <DialogTitle className="text-lg">{title}</DialogTitle>
          <DialogDescription className="text-sm">{description}</DialogDescription>
        </DialogBody>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={disabled}>Cancel</Button>
          <Button variant={confirmVariant} onClick={() => { onConfirm(); onOpenChange(false); }} disabled={disabled}>{confirmLabel}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/* ------------------------------------------------------------------ */
/* Tabs, popovers, dropdowns */
/* ------------------------------------------------------------------ */

export const Tabs = RadixTabs.Root;
export const TabsList = RadixTabs.List;
export const TabsTrigger = RadixTabs.Trigger;
export const TabsContent = RadixTabs.Content;
export function TabsPills({ items, value, onValueChange, ...props }: { items: Array<{ value: string; label: string }>; value: string; onValueChange: (v: string) => void } & Omit<React.ComponentPropsWithoutRef<typeof RadixTabs.Root>, 'value' | 'onValueChange'>) {
  return (
    <RadixTabs.Root value={value} onValueChange={onValueChange} {...props}>
      <TabsList className="mb-6 flex flex-wrap gap-2 rounded-2xl bg-muted/70 p-1.5">
        {items.map((item) => (
          <RadixTabs.Trigger key={item.value} value={item.value} className="rounded-xl px-4 py-2.5 text-sm font-medium text-muted-foreground data-[state=active]:bg-white data-[state=active]:text-primary-900 data-[state=active]:shadow-soft">
            {item.label}
          </RadixTabs.Trigger>
        ))}
      </TabsList>
    </RadixTabs.Root>
  );
}

export const Popover = RadixPopover.Root;
export const PopoverTrigger = RadixPopover.Trigger;
export const PopoverContent = RadixPopover.Content;
export const PopoverPortal = RadixPopover.Portal;
export const DropdownMenu: any = Object.assign(RadixDropdown.Root, {
  Root: RadixDropdown.Root,
  Trigger: RadixDropdown.Trigger,
  Content: RadixDropdown.Content,
  Portal: RadixDropdown.Portal,
  Label: RadixDropdown.Label,
  Item: RadixDropdown.Item,
  Separator: RadixDropdown.Separator,
});
export const DropdownTrigger = RadixDropdown.Trigger;
export const DropdownMenuItem = RadixDropdown.Item;
export const DropdownMenuLabel = RadixDropdown.Label;
export const DropdownMenuSeparator = RadixDropdown.Separator;

export const Tooltip = RadixTooltip.Root;
export const TooltipProvider = RadixTooltip.Provider;
export const TooltipTrigger = RadixTooltip.Trigger;
export const TooltipContent = RadixTooltip.Content;

export const Separator = RadixSeparator.Separator;

/* ------------------------------------------------------------------ */
/* Misc */
/* ------------------------------------------------------------------ */

export function SearchBox({
  value,
  onChange,
  placeholder = 'Search…',
  className,
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  className?: string;
}) {
  return (
    <div className={cn('relative w-full max-w-sm', className)}>
      <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
      <input
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="w-full rounded-xl border border-border bg-card py-2.5 pl-9 pr-4 text-sm shadow-soft focus:border-primary-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-600/40"
      />
    </div>
  );
}

export function Spinner() {
  return <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />;
}

export function Pagination({
  page,
  pageSize,
  total,
  onPageChange,
}: {
  page: number;
  pageSize: number;
  total: number;
  onPageChange: (page: number) => void;
}) {
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  return (
    <div className="flex items-center justify-end gap-3 border-t border-border pt-4">
      <span className="text-sm text-muted-foreground">
        {page}–{Math.min(page * pageSize, total)} of {total}
      </span>
      <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => onPageChange(page - 1)}>
        <ChevronLeft className="h-4 w-4" /> Previous
      </Button>
      <span className="rounded bg-muted px-2 py-1 text-xs font-semibold text-foreground">{page} / {totalPages}</span>
      <Button variant="outline" size="sm" disabled={page >= totalPages} onClick={() => onPageChange(page + 1)}>
        Next <ChevronRight className="h-4 w-4" />
      </Button>
    </div>
  );
}

export { Slot, PanelLeft, PanelLeftClose };
