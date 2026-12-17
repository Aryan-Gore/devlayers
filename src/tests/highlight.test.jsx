import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { useState } from 'react';
import { it, expect, vi } from 'vitest';
import AppProviders from '../app/providers/AppProviders';
import CodeViewer from '../components/code/CodeViewer';
import { catalog } from '../data/components';

// Regression: Prism used to auto-highlight (rewrite innerHTML of) React-owned <code> nodes,
// which crashed React with "The node to be removed is not a child of this node".
it('switching code tabs repeatedly never corrupts the React-owned DOM', async () => {
  const spy = vi.spyOn(console, 'error');
  const user = userEvent.setup();
  const entry = catalog.find((c) => c.slug === 'accordion');
  function Harness() {
    const [fw, setFw] = useState('HTML');
    return (<><button onClick={() => setFw('CSS')}>css</button><button onClick={() => setFw('JavaScript')}>js</button><button onClick={() => setFw('HTML')}>html</button><CodeViewer component={entry} framework={fw} panelId="p" labelledBy="t" /></>);
  }
  render(<MemoryRouter><AppProviders><Harness /></AppProviders></MemoryRouter>);
  for (let i = 0; i < 6; i++) {
    for (const n of ['css', 'js', 'html']) { await user.click(screen.getByRole('button', { name: n })); await new Promise((r) => setTimeout(r, 5)); }
  }
  await new Promise((r) => setTimeout(r, 300));
  expect(spy.mock.calls.filter((c) => String(c[0]?.message ?? c[0]).includes('not a child'))).toHaveLength(0);
});
