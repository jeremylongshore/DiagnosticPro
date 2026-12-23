import { MAX_PHOTO_BYTES, preparePhoto } from "../imageCompress";

const file = (type: string, size: number) => new File([new Uint8Array(size)], "photo", { type });

// jsdom has no canvas, so compression hands the file back untouched here. The
// real shrink is covered in a browser by e2e/phone-intake.spec.ts.
describe('preparePhoto', () => {
  test.each(['image/jpeg', 'image/png', 'image/webp'])('accepts %s', async (type) => {
    await expect(preparePhoto(file(type, 1024))).resolves.toBeInstanceOf(Blob);
  });
  test('refuses other types and empty files with a reason', async () => {
    await expect(preparePhoto(file('image/gif', 1024))).rejects.toThrow('JPEG, PNG or WebP');
    await expect(preparePhoto(file('image/png', 0))).rejects.toThrow('empty');
  });
  test('refuses a photo that is still too big after shrinking', async () => {
    await expect(preparePhoto(file('image/png', MAX_PHOTO_BYTES + 1))).rejects.toThrow('could not shrink');
  });
});
