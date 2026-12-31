import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import RepresentationBrowser from './RepresentationBrowser';
import { apiFetch } from '../../lib/api';

import type { PermalinkResponse } from '../../types/types';

const PermalinkContent: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const [data, setData] = useState<PermalinkResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [imageDataUrl, setImageDataUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!id) return;

    const run = async () => {
      try {
        setError(null);
        setImageDataUrl(null);

        const fc = await apiFetch<PermalinkResponse>(`/get/${id}`);
        setData(fc);

        if (fc.has_image) {
          const img = await apiFetch<{ image_data_url?: string }>(`/get/${id}/image`);
          setImageDataUrl(img?.image_data_url ?? null);
        }
      } catch (err: any) {
        console.error(err);
        setError(err.message || 'Failed to load STEM image');
      }
    };

    run();
  }, [id]);

  if (error) return <p role="alert">This STEM image could not be loaded. {error}</p>;
  if (!data) return <p role="status">Loading STEM image…</p>;

  const sharedPath =
    data.is_published && data.public_slug && data.sharing !== 'private'
      ? `/p/${encodeURIComponent(data.public_slug)}`
      : null;
  const sharedUrl = sharedPath ? `${window.location.origin}${sharedPath}` : null;

  return (
    <div style={{ maxWidth: '1100px', margin: '0 auto' }}>
      <h1>{data.title || 'STEM image'}</h1>
      {/* What the owner needs to know that a visitor does not: whether it is shared, and where to change it. */}
      <p>
        <Link to={`/editor/${encodeURIComponent(id ?? '')}`}>Edit</Link>
        {' · '}
        {sharedPath ? (
          <>
            Shared at <a href={sharedPath}>{sharedUrl}</a>
          </>
        ) : (
          'Not shared yet.'
        )}
      </p>
      <RepresentationBrowser
        data={data.json_data}
        diagramType={data.flowchart_type}
        summary={data.summary}
        shortAlt={data.short_alt}
        title={data.title}
        imageDataUrl={imageDataUrl}
        editPath={id ? `/editor/${encodeURIComponent(id)}` : undefined}
        copyLinkUrl={sharedUrl}
      />
    </div>
  );
};

export default PermalinkContent;
