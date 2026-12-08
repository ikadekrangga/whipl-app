import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { cellStates } from '@whipl/ui-tokens';
import { describe, expect, it } from 'vitest';

import { renderWithIntl } from '../../test/render';
import { Button } from './button';
import { CellSwatch } from './cell-swatch';
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from './dialog';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from './dropdown-menu';
import { Input } from './input';
import { Skeleton } from './skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from './tabs';
import { ToastProvider, useToast } from './toast';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from './tooltip';

describe('Button', () => {
  it('is a button with the primary look by default, and keeps extra classes', () => {
    render(<Button className="w-full">Simpan</Button>);
    const button = screen.getByRole('button', { name: 'Simpan' });
    expect(button.className).toContain('bg-accent');
    expect(button.className).toContain('w-full');
    expect(button.className).toContain('h-11');
  });

  it('asChild gives a link the button look', () => {
    render(
      <Button asChild variant="outline" size="sm">
        <a href="/x">Tautan</a>
      </Button>,
    );
    const link = screen.getByRole('link', { name: 'Tautan' });
    expect(link.className).toContain('border-border-strong');
    expect(link.className).not.toContain('bg-accent');
  });

  it('a disabled button ignores clicks', async () => {
    let clicks = 0;
    render(
      <Button disabled onClick={() => (clicks += 1)}>
        Kirim
      </Button>,
    );
    await userEvent.click(screen.getByRole('button', { name: 'Kirim' }));
    expect(clicks).toBe(0);
  });
});

describe('Input and Skeleton', () => {
  it('Input is labelled by its <label> and marks an invalid value', () => {
    render(
      <>
        <label htmlFor="email">Email</label>
        <Input id="email" aria-invalid="true" />
      </>,
    );
    const input = screen.getByLabelText('Email');
    expect(input).toHaveProperty('type', 'text');
    expect(input.className).toContain('aria-invalid:border-danger');
  });

  it('Skeleton is hidden from assistive technology', () => {
    const { container } = render(<Skeleton className="h-4" />);
    expect(container.firstElementChild?.getAttribute('aria-hidden')).toBe('true');
  });
});

describe('CellSwatch', () => {
  it.each(cellStates)('draws the %s state with its non-colour marker', (state) => {
    const { container } = render(<CellSwatch state={state} value={4} />);
    const cell = container.firstElementChild as HTMLElement;
    expect(cell.dataset['state']).toBe(state);
    expect(cell.textContent).toBe('4');
    const marker = {
      current: () => cell.className.includes('border-[3px]'),
      window: () => cell.className.includes('border-dashed'),
      read: () => cell.querySelector('.rounded-full') !== null,
      written: () => cell.querySelector('svg.lucide-check') !== null,
      match: () => cell.querySelector('svg.lucide-check') !== null,
      mismatch: () => cell.querySelector('svg.lucide-x') !== null,
    }[state];
    expect(marker()).toBe(true);
  });
});

describe('Dialog', () => {
  it('opens as a labelled modal, closes on Escape and returns focus to the trigger', async () => {
    const user = userEvent.setup();
    renderWithIntl(
      <Dialog>
        <DialogTrigger asChild>
          <Button>Hapus akun</Button>
        </DialogTrigger>
        <DialogContent>
          <DialogTitle>Hapus akun?</DialogTitle>
          <DialogDescription>Tindakan ini tidak bisa dibatalkan.</DialogDescription>
        </DialogContent>
      </Dialog>,
    );
    const trigger = screen.getByRole('button', { name: 'Hapus akun' });
    await user.click(trigger);
    const dialog = screen.getByRole('dialog', { name: 'Hapus akun?' });
    expect(dialog.getAttribute('aria-describedby')).not.toBeNull();
    expect(screen.getByRole('button', { name: 'Tutup' })).toBeDefined();

    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.activeElement).toBe(trigger);
  });

  it('the close button closes it', async () => {
    const user = userEvent.setup();
    renderWithIntl(
      <Dialog defaultOpen>
        <DialogContent>
          <DialogTitle>Info</DialogTitle>
          <DialogDescription>Isi</DialogDescription>
        </DialogContent>
      </Dialog>,
    );
    await user.click(screen.getByRole('button', { name: 'Tutup' }));
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});

describe('Tabs', () => {
  it('moves between tabs with the arrow keys', async () => {
    const user = userEvent.setup();
    render(
      <Tabs defaultValue="kode">
        <TabsList aria-label="Panel">
          <TabsTrigger value="kode">Kode</TabsTrigger>
          <TabsTrigger value="variabel">Variabel</TabsTrigger>
        </TabsList>
        <TabsContent value="kode">Isi kode</TabsContent>
        <TabsContent value="variabel">Isi variabel</TabsContent>
      </Tabs>,
    );
    await user.tab();
    expect(document.activeElement).toBe(screen.getByRole('tab', { name: 'Kode' }));
    await user.keyboard('{ArrowRight}');
    const second = screen.getByRole('tab', { name: 'Variabel' });
    expect(document.activeElement).toBe(second);
    expect(second.getAttribute('aria-selected')).toBe('true');
    expect(screen.getByRole('tabpanel').textContent).toBe('Isi variabel');
  });
});

describe('DropdownMenu', () => {
  it('opens from the keyboard and runs the chosen item', async () => {
    const user = userEvent.setup();
    const chosen: string[] = [];
    render(
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button>Aksi</Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent>
          <DropdownMenuItem onSelect={() => chosen.push('salin')}>Salin</DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem onSelect={() => chosen.push('hapus')}>Hapus</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>,
    );
    await user.tab();
    await user.keyboard('{Enter}');
    expect(screen.getByRole('menu')).toBeDefined();
    await user.click(screen.getByRole('menuitem', { name: 'Hapus' }));
    expect(chosen).toEqual(['hapus']);
    expect(screen.queryByRole('menu')).toBeNull();
  });
});

describe('Tooltip', () => {
  it('shows on keyboard focus', async () => {
    const user = userEvent.setup();
    render(
      <TooltipProvider delayDuration={0}>
        <Tooltip>
          <TooltipTrigger asChild>
            <Button size="icon" aria-label="Langkah berikutnya">
              →
            </Button>
          </TooltipTrigger>
          <TooltipContent>Langkah berikutnya (L)</TooltipContent>
        </Tooltip>
      </TooltipProvider>,
    );
    await user.tab();
    expect((await screen.findByRole('tooltip')).textContent).toBe('Langkah berikutnya (L)');
  });
});

describe('Toast', () => {
  function Notify() {
    const { toast } = useToast();
    return (
      <>
        <Button onClick={() => toast({ title: 'Tersimpan' })}>Biasa</Button>
        <Button
          onClick={() =>
            toast({ title: 'Gagal menyimpan', description: 'Coba lagi.', variant: 'danger' })
          }
        >
          Galat
        </Button>
      </>
    );
  }

  it('shows notifications and dismisses them with the close button', async () => {
    const user = userEvent.setup();
    renderWithIntl(
      <ToastProvider>
        <Notify />
      </ToastProvider>,
    );
    await user.click(screen.getByRole('button', { name: 'Galat' }));
    await user.click(screen.getByRole('button', { name: 'Biasa' }));
    expect(screen.getAllByText('Gagal menyimpan').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Coba lagi.').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Tersimpan').length).toBeGreaterThan(0);

    const [close] = screen.getAllByRole('button', { name: 'Tutup notifikasi' });
    await act(async () => {
      await user.click(close as HTMLElement);
    });
    expect(screen.getAllByRole('button', { name: 'Tutup notifikasi' })).toHaveLength(1);
  });

  it('useToast outside the provider is a programming error', () => {
    const onError = (event: ErrorEvent) => event.preventDefault();
    window.addEventListener('error', onError);
    expect(() => render(<Notify />)).toThrow('useToast must be used inside <ToastProvider>');
    window.removeEventListener('error', onError);
  });
});
