import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import ResponseBinary from './ResponseBinary';
import { words } from './coverage/cellsTestData';
import type { BinaryResponse } from './query/binaryResponse';

const NETCDF: BinaryResponse = {
  url: 'blob:netcdf-1',
  filename: 'global-10km-cube.nc',
  mediaType: 'application/x-netcdf',
  format: 'NetCDF',
  sizeBytes: 24576,
};

describe('ResponseBinary', () => {
  it('shows the binary view with format, content type, size, headers, and a Download link', () => {
    const html = renderToStaticMarkup(
      <ResponseBinary
        binary={NETCDF}
        contentType="application/x-netcdf"
        headers={[
          { name: 'content-disposition', value: 'attachment; filename="global-10km-cube.nc"' },
          { name: 'content-type', value: 'application/x-netcdf' },
        ]}
      />,
    );

    const text = words(html);
    expect(text).toContain('Binary response');
    expect(text).toContain('Format NetCDF');
    expect(text).toContain('Content-Type application/x-netcdf');
    expect(text).toContain('Size 24.6 KB (24576 B)');
    expect(text).toContain('Filename global-10km-cube.nc');
    expect(text).toContain('Headers content-disposition attachment; filename="global-10km-cube.nc" content-type application/x-netcdf');
    expect(html).toContain('href="blob:netcdf-1"');
    expect(html).toContain('download="global-10km-cube.nc"');
    expect(html).toContain('>Download<');
  });

  it('omits Format when unrecognized, shows None for missing Content-Type, and omits Headers when empty', () => {
    const html = renderToStaticMarkup(
      <ResponseBinary
        binary={{ url: 'blob:bin-1', filename: 'response.bin', mediaType: '', format: null, sizeBytes: 12 }}
        contentType=""
        headers={[]}
      />,
    );

    const text = words(html);
    expect(text).toContain('Binary response');
    expect(text).not.toContain('Format ');
    expect(text).toContain('Content-Type None');
    expect(text).toContain('Size 12 B');
    expect(text).not.toContain('Headers');
    expect(html).toContain('download="response.bin"');
  });
});
