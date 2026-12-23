import { render, screen, waitFor, fireEvent } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import "@testing-library/jest-dom";
import { PhotoAttachPanel } from "../PhotoAttachPanel";
import type { EvidenceItem, EvidenceTransport } from "@/services/evidence";

URL.createObjectURL = () => 'blob:mock';
URL.revokeObjectURL = () => undefined;

const photo = (name: string, type = 'image/png') => new File([new Uint8Array(1000)], name, { type });
const stored = (id: string): EvidenceItem => ({ id, kind: 'photo', mime: 'image/jpeg', bytes: 12345, status: 'uploaded' });

function choose(files: File[], input = 'photo-attach-library-input') {
  fireEvent.change(screen.getByTestId(input), { target: { files } });
}

function setup(overrides: Partial<EvidenceTransport> = {}) {
  const transport: EvidenceTransport = {
    list: jest.fn(async () => ({ evidence: [] })),
    upload: jest.fn(async (_id: string, _blob: Blob, name: string) => ({ evidence: stored(`ev_${name}`) })),
    remove: jest.fn(async () => undefined),
    ...overrides
  };
  const onBusyChange = jest.fn();
  render(<PhotoAttachPanel submissionId="sub_1" evidenceToken="token" transport={transport} onBusyChange={onBusyChange} />);
  return { transport, onBusyChange };
}

describe('PhotoAttachPanel', () => {
  it('uploads as soon as photos are chosen, with no second button', async () => {
    const { transport } = setup();
    choose([photo('a.png'), photo('b.png')]);
    expect(await screen.findByTestId('photo-remove-ev_a.png')).toBeInTheDocument();
    expect(await screen.findByTestId('photo-remove-ev_b.png')).toBeInTheDocument();
    expect(transport.upload).toHaveBeenCalledTimes(2);
    expect(transport.upload).toHaveBeenCalledWith('sub_1', expect.anything(), 'a.png', 'token');
  });

  it('reports busy until the upload finishes', async () => {
    let finish!: () => void;
    const { onBusyChange } = setup({
      upload: jest.fn(() => new Promise((resolve) => { finish = () => resolve({ evidence: stored('ev_slow') }); }))
    });
    choose([photo('slow.png')]);
    await waitFor(() => expect(onBusyChange).toHaveBeenLastCalledWith(true));
    await waitFor(() => expect(finish).toBeDefined());
    finish();
    await waitFor(() => expect(onBusyChange).toHaveBeenLastCalledWith(false));
  });

  it('keeps a failed photo, says why, stops being busy, and retries it', async () => {
    const upload = jest.fn()
      .mockRejectedValueOnce(new TypeError('Failed to fetch'))
      .mockResolvedValueOnce({ evidence: stored('ev_again') });
    const { onBusyChange } = setup({ upload });
    choose([photo('leak.png')]);
    expect(await screen.findByText(/leak.png is not attached. The connection dropped/)).toBeInTheDocument();
    expect(onBusyChange).toHaveBeenLastCalledWith(false);
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByTestId('photo-remove-ev_again')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('one bad file does not stop the good ones', async () => {
    const { transport } = setup();
    choose([photo('clip.gif', 'image/gif'), photo('ok.png')]);
    expect(await screen.findByText(/clip.gif is not attached. Use a JPEG, PNG or WebP/)).toBeInTheDocument();
    expect(await screen.findByTestId('photo-remove-ev_ok.png')).toBeInTheDocument();
    expect(transport.upload).toHaveBeenCalledTimes(1);
  });

  it('counts photos already attached toward the limit of three', async () => {
    const { transport } = setup({ list: jest.fn(async () => ({ evidence: [stored('ev_old')] })) });
    await screen.findByTestId('photo-remove-ev_old');
    choose(['a', 'b', 'c'].map((name) => photo(`${name}.png`)));
    expect(await screen.findByText(/Up to 3 photos/)).toBeInTheDocument();
    await waitFor(() => expect(transport.upload).toHaveBeenCalledTimes(2));
    expect(screen.getByTestId('photo-attach-camera')).toBeDisabled();
  });

  it('removes an attached photo', async () => {
    const { transport } = setup({ list: jest.fn(async () => ({ evidence: [stored('ev_old')] })) });
    await userEvent.click(await screen.findByTestId('photo-remove-ev_old'));
    await waitFor(() => expect(screen.queryByTestId('photo-remove-ev_old')).not.toBeInTheDocument());
    expect(transport.remove).toHaveBeenCalledWith('sub_1', 'ev_old', 'token');
  });

  it('opens the rear camera on phones', () => {
    setup();
    expect(screen.getByTestId('photo-attach-camera-input')).toHaveAttribute('capture', 'environment');
  });
});
