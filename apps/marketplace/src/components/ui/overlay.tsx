import type { ReactNode } from 'react';
import * as D from '@radix-ui/react-dialog';
import * as P from '@radix-ui/react-popover';
import * as M from '@radix-ui/react-dropdown-menu';
import * as T from '@radix-ui/react-tabs';
import * as S from '@radix-ui/react-switch';
import * as C from '@radix-ui/react-checkbox';
import { Drawer } from 'vaul';
import { Check, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useMediaQuery } from '@/lib/hooks';

export function Dialog({ open, onOpenChange, title, description, children, className, footer }: { open: boolean; onOpenChange: (o: boolean) => void; title: string; description?: ReactNode; children?: ReactNode; className?: string; footer?: ReactNode }) {
  return (
    <D.Root open={open} onOpenChange={onOpenChange}>
      <D.Portal>
        <D.Overlay className="fixed inset-0 z-50 bg-[hsl(var(--shadow)/0.45)] backdrop-blur-[2px] data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=closed]:animate-out data-[state=closed]:fade-out-0" />
        <D.Content className={cn('fixed left-1/2 top-1/2 z-50 max-h-[90dvh] w-[calc(100%-2rem)] max-w-lg -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-2xl border bg-surface p-6 shadow-pop data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-[0.98]', className)}>
          <D.Title className="pr-8 text-lg font-bold">{title}</D.Title>
          {description ? <D.Description className="mt-1 text-sm text-muted-foreground">{description}</D.Description> : <D.Description className="sr-only">{title}</D.Description>}
          <div className="mt-4">{children}</div>
          {footer && <div className="mt-6 flex flex-wrap justify-end gap-2">{footer}</div>}
          <D.Close className="absolute right-4 top-4 grid size-8 place-items-center rounded-full text-muted-foreground hover:bg-muted" aria-label="Close">
            <X className="size-4" />
          </D.Close>
        </D.Content>
      </D.Portal>
    </D.Root>
  );
}

/** Bottom sheet on phones, dialog on larger screens. */
export function Sheet({ open, onOpenChange, title, description, children, footer, wide }: { open: boolean; onOpenChange: (o: boolean) => void; title: string; description?: ReactNode; children: ReactNode; footer?: ReactNode; wide?: boolean }) {
  const desktop = useMediaQuery('(min-width: 768px)');
  if (desktop)
    return (
      <Dialog open={open} onOpenChange={onOpenChange} title={title} description={description} footer={footer} className={wide ? 'max-w-2xl' : undefined}>
        {children}
      </Dialog>
    );
  return (
    <Drawer.Root open={open} onOpenChange={onOpenChange} repositionInputs={false}>
      <Drawer.Portal>
        <Drawer.Overlay className="fixed inset-0 z-50 bg-[hsl(var(--shadow)/0.45)]" />
        <Drawer.Content className="fixed inset-x-0 bottom-0 z-50 flex max-h-[92dvh] flex-col rounded-t-3xl border-t bg-surface outline-none">
          <div className="mx-auto mt-2.5 h-1.5 w-10 shrink-0 rounded-full bg-muted" aria-hidden />
          <div className="px-5 pb-2 pt-3">
            <Drawer.Title className="text-lg font-bold">{title}</Drawer.Title>
            {description ? <Drawer.Description className="mt-0.5 text-sm text-muted-foreground">{description}</Drawer.Description> : <Drawer.Description className="sr-only">{title}</Drawer.Description>}
          </div>
          <div className="flex-1 overflow-y-auto px-5 pb-4">{children}</div>
          {footer && <div className="flex gap-2 border-t px-5 py-3 pb-safe [&>*]:flex-1">{footer}</div>}
        </Drawer.Content>
      </Drawer.Portal>
    </Drawer.Root>
  );
}

export const Popover = P.Root;
export const PopoverTrigger = P.Trigger;
export function PopoverContent({ className, children, align = 'start', ...p }: P.PopoverContentProps) {
  return (
    <P.Portal>
      <P.Content align={align} sideOffset={8} collisionPadding={12} className={cn('z-50 rounded-2xl border bg-surface p-3 shadow-pop outline-none data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-[0.98]', className)} {...p}>
        {children}
      </P.Content>
    </P.Portal>
  );
}

export const Menu = M.Root;
export const MenuTrigger = M.Trigger;
export function MenuContent({ className, children, align = 'end', ...p }: M.DropdownMenuContentProps) {
  return (
    <M.Portal>
      <M.Content align={align} sideOffset={8} className={cn('z-50 min-w-56 rounded-xl border bg-surface p-1.5 shadow-pop data-[state=open]:animate-in data-[state=open]:fade-in-0', className)} {...p}>
        {children}
      </M.Content>
    </M.Portal>
  );
}
export function MenuItem({ className, ...p }: M.DropdownMenuItemProps) {
  return <M.Item className={cn('flex cursor-pointer select-none items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm outline-none data-[highlighted]:bg-muted [&_svg]:size-4 [&_svg]:text-muted-foreground', className)} {...p} />;
}
export const MenuSeparator = () => <M.Separator className="my-1 h-px bg-border" />;
export const MenuLabel = ({ children }: { children: ReactNode }) => <M.Label className="px-2.5 py-1.5 text-xs font-medium text-muted-foreground">{children}</M.Label>;

export const Tabs = T.Root;
export function TabsList({ className, ...p }: T.TabsListProps) {
  return <T.List className={cn('scrollbar-none flex gap-1 overflow-x-auto border-b', className)} {...p} />;
}
export function TabsTrigger({ className, ...p }: T.TabsTriggerProps) {
  return <T.Trigger className={cn('relative -mb-px whitespace-nowrap border-b-2 border-transparent px-3 py-2.5 text-sm font-semibold text-muted-foreground transition-colors hover:text-foreground data-[state=active]:border-primary data-[state=active]:text-foreground', className)} {...p} />;
}
export const TabsContent = ({ className, ...p }: T.TabsContentProps) => <T.Content className={cn('pt-5 outline-none', className)} {...p} />;

export function Switch({ className, ...p }: S.SwitchProps) {
  return (
    <S.Root className={cn('relative inline-flex h-6 w-11 shrink-0 items-center rounded-full bg-input transition-colors data-[state=checked]:bg-primary disabled:opacity-50', className)} {...p}>
      <S.Thumb className="block size-5 translate-x-0.5 rounded-full bg-white shadow transition-transform data-[state=checked]:translate-x-[22px]" />
    </S.Root>
  );
}
export function Checkbox({ className, ...p }: C.CheckboxProps) {
  return (
    <C.Root className={cn('grid size-5 shrink-0 place-items-center rounded-md border border-input bg-surface data-[state=checked]:border-primary data-[state=checked]:bg-primary data-[state=checked]:text-primary-foreground', className)} {...p}>
      <C.Indicator>
        <Check className="size-3.5" strokeWidth={3} />
      </C.Indicator>
    </C.Root>
  );
}
