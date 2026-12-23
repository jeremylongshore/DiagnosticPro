import { render, screen, waitFor, fireEvent } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import "@testing-library/jest-dom";
import { DocumentAttachPanel } from "../DocumentAttachPanel";
import type { DocumentEvidenceTransport, EvidenceItem } from "@/services/evidence";

const file = (name: string, type: string) => new File(['work order WO-1042'], name, { type });

function choose(files: File[], input = 'document-attach-input') {
  fireEvent.change(screen.getByTestId(input), { target: { files } });
}

function setup(evidence: EvidenceItem[] = []) {
  const transport: DocumentEvidenceTransport = {
    list: jest.fn(async () => ({ evidence })),
    upload: jest.fn(async (_id: string, blob: Blob, originalName: string, kind) => ({
      evidence: { id: `ev_${originalName}`, kind, mime: blob.type, bytes: 2048, originalName, status: 'ready' }
    })),
    remove: jest.fn(async () => undefined)
  };
  render(<DocumentAttachPanel submissionId="sub_1" evidenceToken="token" transport={transport} />);
  return transport;
}

describe('DocumentAttachPanel', () => {
  it('uploads a photographed work order as a work order', async () => {
    const transport = setup();
    await userEvent.click(screen.getByTestId('document-attach-camera'));
    choose([file('IMG_1.jpg', 'image/jpeg')], 'document-attach-camera-input');
    expect(await screen.findByText(/We read it when we write your report/)).toBeInTheDocument();
    expect(transport.upload).toHaveBeenCalledWith('sub_1', expect.anything(), 'IMG_1.jpg', 'work_order', 'token');
  });

  it('uploads a chosen file at once with the kind that was picked', async () => {
    const transport = setup();
    await userEvent.click(screen.getByTestId('document-attach-work-order'));
    choose([file('estimate.pdf', 'application/pdf')]);
    expect(await screen.findByText(/Attached and readable/)).toBeInTheDocument();
    await userEvent.click(screen.getByTestId('document-attach-relevant'));
    choose([file('notes.txt', 'text/plain')]);
    await screen.findByText('notes.txt');
    expect((transport.upload as jest.Mock).mock.calls.map((call) => call[3])).toEqual(['work_order', 'document']);
  });

  it('refuses an unsupported file with a reason and lets it be dismissed', async () => {
    const transport = setup();
    choose([file('invoice.exe', 'application/octet-stream')]);
    expect(await screen.findByText(/invoice.exe is not attached. Use a photo, PDF/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Remove' }));
    expect(screen.queryByText(/invoice.exe/)).not.toBeInTheDocument();
    expect(transport.upload).not.toHaveBeenCalled();
  });

  it('lists only documents and says plainly when a scan cannot be read', async () => {
    setup([
      { id: 'ev_photo', kind: 'photo', mime: 'image/png', bytes: 1000, status: 'ready' },
      { id: 'ev_scan', kind: 'work_order', mime: 'application/pdf', bytes: 5000, originalName: 'scan.pdf', status: 'needs_ocr' }
    ]);
    expect(await screen.findByText(/Scanned file we can't read/)).toBeInTheDocument();
    expect(screen.queryByTestId('document-remove-ev_photo')).not.toBeInTheDocument();
  });

  it('removes an attached document', async () => {
    const transport = setup([{ id: 'ev_a', kind: 'document', mime: 'text/plain', bytes: 10, originalName: 'a.txt', status: 'ready' }]);
    await userEvent.click(await screen.findByRole('button', { name: 'Remove a.txt' }));
    await waitFor(() => expect(screen.queryByText('a.txt')).not.toBeInTheDocument());
    expect(transport.remove).toHaveBeenCalledWith('sub_1', 'ev_a', 'token');
  });
});
