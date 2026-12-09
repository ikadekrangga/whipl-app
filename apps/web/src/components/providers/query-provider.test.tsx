import { useMutation, useQuery } from '@tanstack/react-query';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { type ReactElement, useState } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';

import { apiRequest, applyFieldErrors, resetCsrfToken } from '../../lib/api-client';
import { api, problem, server, useMswServer } from '../../test/msw';
import { renderWithIntl } from '../../test/render';
import { ToastProvider } from '../ui/toast';
import { QueryProvider } from './query-provider';

useMswServer();

beforeEach(() => {
  resetCsrfToken();
  server.use(
    http.get('*/runtime-config', () => HttpResponse.json({ sentryDsn: null, environment: 'test' })),
    http.get(api('/auth/csrf'), () => HttpResponse.json({ csrfToken: 't' })),
  );
});

const progressSchema = z.object({ items: z.array(z.unknown()) });

function Progress() {
  const query = useQuery({
    queryKey: ['me', 'progress'],
    queryFn: ({ signal }) => apiRequest('/me/progress', { schema: progressSchema, signal }),
  });
  return <p>{query.status}</p>;
}

function SaveButton({ toast }: { toast?: boolean }) {
  const [fieldError, setFieldError] = useState('');
  const mutation = useMutation({
    mutationFn: () => apiRequest('/me/profile', { method: 'PATCH', body: { displayName: '' } }),
    ...(toast === undefined ? {} : { meta: { toast } }),
    onError: (error) => {
      applyFieldErrors(error, (name, { message }) => {
        setFieldError(`${name}: ${message}`);
      });
    },
  });
  return (
    <>
      <button type="button" onClick={() => mutation.mutate()}>
        {mutation.status}
      </button>
      <p>{fieldError}</p>
    </>
  );
}

function renderApp(ui: ReactElement, path: string) {
  const navigation = { redirectToLogin: vi.fn(), currentPath: () => path };
  renderWithIntl(
    <ToastProvider>
      <QueryProvider navigation={navigation}>{ui}</QueryProvider>
    </ToastProvider>,
  );
  return navigation;
}

describe('QueryProvider', () => {
  it('sends a 401 on a private page to the login page, returning there afterwards', async () => {
    server.use(http.get(api('/me/progress'), () => problem(401, 'unauthenticated')));
    const navigation = renderApp(<Progress />, '/me/snippets?page=2');

    await waitFor(() => {
      expect(navigation.redirectToLogin).toHaveBeenCalledWith('/me/snippets?page=2');
    });
    expect(screen.queryByText(/Sesi Anda sudah berakhir/)).toBeNull();
  });

  it('does not redirect on a public page', async () => {
    server.use(http.get(api('/me/progress'), () => problem(401, 'unauthenticated')));
    const navigation = renderApp(<Progress />, '/series/konvolusi');

    expect(await screen.findByText('error')).toBeTruthy();
    expect(navigation.redirectToLogin).not.toHaveBeenCalled();
  });

  it('shows a failed mutation in the global toast, in Indonesian', async () => {
    server.use(http.patch(api('/me/profile'), () => problem(500, 'internal_error')));
    renderApp(<SaveButton />, '/me/settings');

    await userEvent.click(screen.getByRole('button', { name: 'idle' }));

    expect(
      await screen.findByText('Terjadi kesalahan di server. Coba lagi sebentar lagi.'),
    ).toBeTruthy();
  });

  it('leaves 422 field errors to the form', async () => {
    server.use(
      http.patch(api('/me/profile'), () =>
        problem(422, 'validation_failed', {
          errors: [{ path: 'displayName', message: 'Wajib diisi' }],
        }),
      ),
    );
    renderApp(<SaveButton />, '/me/settings');

    await userEvent.click(screen.getByRole('button', { name: 'idle' }));

    expect(await screen.findByText('displayName: Wajib diisi')).toBeTruthy();
    expect(screen.queryByText('Beberapa isian belum valid.')).toBeNull();
  });

  it('skips the toast when the mutation opts out', async () => {
    server.use(http.patch(api('/me/profile'), () => problem(409, 'conflict')));
    renderApp(<SaveButton toast={false} />, '/me/settings');

    await userEvent.click(screen.getByRole('button', { name: 'idle' }));

    expect(await screen.findByRole('button', { name: 'error' })).toBeTruthy();
    expect(screen.queryByText(/bentrok/)).toBeNull();
  });
});
