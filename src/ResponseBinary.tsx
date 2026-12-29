import { Fragment } from 'react';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Typography from '@mui/material/Typography';
import DownloadIcon from '@mui/icons-material/Download';
import type { ResponseHeader } from './api/sendRequest';
import type { BinaryResponse } from './query/binaryResponse';
import { formatBytes } from './utils/formatResponse';

const exactly = (bytes: number) => (bytes < 1000 ? `${bytes} B` : `${formatBytes(bytes)} (${bytes} B)`);

const TITLE_SX = { display: 'block', color: 'text.secondary', fontWeight: 500, mb: 0.5 };

// A binary response in Data: format, content type, size, headers, and a Download button for the intact blob.
export default function ResponseBinary({
  binary,
  contentType,
  headers,
}: {
  binary: BinaryResponse;
  contentType: string;
  headers: ResponseHeader[];
}) {
  const details: [string, string][] = [
    ...(binary.format ? [['Format', binary.format] as [string, string]] : []),
    ['Content-Type', contentType || 'None'],
    ['Size', exactly(binary.sizeBytes)],
    ['Filename', binary.filename],
  ];

  return (
    <Box sx={{ flex: 1, minHeight: 0, overflow: 'auto', p: 2, containerType: 'inline-size' }}>
      <Typography component="h2" variant="subtitle2" sx={{ mb: 0.5 }}>
        Binary response
      </Typography>
      <Typography variant="body2" sx={{ color: 'text.secondary', mb: 2 }}>
        This response is binary data and can&apos;t be previewed as text. Download it to inspect it in another tool.
      </Typography>

      <Button
        variant="contained"
        size="small"
        component="a"
        href={binary.url}
        download={binary.filename}
        startIcon={<DownloadIcon fontSize="small" />}
        sx={{ textTransform: 'none', mb: 2.5 }}
      >
        Download
      </Button>

      <Typography component="h3" variant="caption" sx={TITLE_SX}>Details</Typography>
      <Box
        component="dl"
        sx={{
          display: 'grid',
          gridTemplateColumns: '14ch minmax(0, 1fr)',
          columnGap: 2,
          rowGap: 0.25,
          m: 0,
          mb: 2,
          fontFamily: 'monospace',
          fontSize: '0.75rem',
          lineHeight: '18px',
          '& dd': { m: 0, overflowWrap: 'anywhere' },
        }}
      >
        {details.map(([label, value]) => (
          <Fragment key={label}>
            <Box component="dt" sx={{ color: 'text.secondary' }}>{label}</Box>
            <Box component="dd">{value}</Box>
          </Fragment>
        ))}
      </Box>

      {headers.length > 0 && (
        <>
          <Typography component="h3" variant="caption" sx={TITLE_SX}>Headers</Typography>
          <Box
            component="dl"
            sx={{
              display: 'grid',
              gridTemplateColumns: 'minmax(0, 1fr)',
              columnGap: 1,
              m: 0,
              fontFamily: 'monospace',
              fontSize: '0.75rem',
              lineHeight: '18px',
              '& dt': { overflowWrap: 'anywhere' },
              '& dd': { m: 0, mb: 1, overflowWrap: 'anywhere' },
              '@container (min-width: 440px)': {
                gridTemplateColumns: 'minmax(0, 214px) minmax(0, 1fr)',
                '& dd': { mb: 0 },
              },
            }}
          >
            {headers.map(({ name, value }, index) => (
              <Fragment key={`${name}-${index}`}>
                <Box component="dt" sx={{ color: 'primary.main' }}>{name}</Box>
                <Box component="dd">{value}</Box>
              </Fragment>
            ))}
          </Box>
        </>
      )}
    </Box>
  );
}
