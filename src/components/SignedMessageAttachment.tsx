import React, { useCallback, useEffect, useState } from 'react';
import { AlertCircle, Loader2, RefreshCw } from 'lucide-react';
import { getMediaClient, MediaClientError } from '../lib/media/client';

interface SignedMessageAttachmentProps {
  attachmentKey: string | null;
  conversationId: string;
  localPreviewUrl?: string | null;
  isSending?: boolean;
  isOwn: boolean;
  onOpenPreview?: (imageUrl: string) => void;
}

export function SignedMessageAttachment({
  attachmentKey,
  conversationId,
  localPreviewUrl,
  isSending = false,
  isOwn,
  onOpenPreview,
}: SignedMessageAttachmentProps) {
  const [signedUrl, setSignedUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState<boolean>(
    Boolean(attachmentKey && !localPreviewUrl)
  );
  const [error, setError] = useState<string | null>(null);
  const [refreshAttempt, setRefreshAttempt] = useState(0);
  const [imageRetriedOnce, setImageRetriedOnce] = useState(false);

  const fetchSignedUrl = useCallback(
    async (forceRefresh: boolean) => {
      if (!attachmentKey) return null;
      return getMediaClient().signMessageAttachment(attachmentKey, {
        conversationId,
        forceRefresh,
      });
    },
    [attachmentKey, conversationId]
  );

  useEffect(() => {
    setImageRetriedOnce(false);
    if (!attachmentKey || localPreviewUrl) {
      setLoading(false);
      setError(null);
      return;
    }

    let active = true;
    setLoading(true);
    setError(null);

    void fetchSignedUrl(refreshAttempt > 0)
      .then((res) => {
        if (!active || !res) return;
        setSignedUrl(res.signedUrl);
      })
      .catch((err) => {
        if (!active) return;
        setSignedUrl(null);
        if (err instanceof MediaClientError && err.status === 403) {
          setError('Access denied for this attachment.');
        } else {
          setError(
            err instanceof Error && err.message.trim()
              ? err.message.trim()
              : 'Could not load image attachment.'
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [attachmentKey, localPreviewUrl, refreshAttempt, fetchSignedUrl]);

  const handleImageError = () => {
    if (localPreviewUrl) return;
    if (!imageRetriedOnce && attachmentKey) {
      setImageRetriedOnce(true);
      setRefreshAttempt((n) => n + 1);
      return;
    }
    setError('Image attachment could not be loaded.');
  };

  const resolvedSrc = localPreviewUrl || signedUrl;

  if (loading && !resolvedSrc) {
    return (
      <div
        className={`w-48 h-36 rounded-lg flex flex-col items-center justify-center gap-1.5 text-xs ${
          isOwn
            ? 'bg-white/15 text-white/90'
            : 'bg-brand-cream border border-brand-border text-brand-muted'
        }`}
      >
        <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
        <span>Loading photo...</span>
      </div>
    );
  }

  if (error && !resolvedSrc) {
    return (
      <div
        className={`rounded-lg px-3 py-2 text-xs space-y-1.5 ${
          isOwn
            ? 'bg-white/15 text-white'
            : 'bg-brand-cream border border-brand-border text-brand-ink'
        }`}
      >
        <div className="flex items-center gap-1.5">
          <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </div>
        {attachmentKey && (
          <button
            type="button"
            onClick={() => {
              setImageRetriedOnce(false);
              setRefreshAttempt((n) => n + 1);
            }}
            className={`inline-flex items-center gap-1 font-semibold underline cursor-pointer ${
              isOwn ? 'text-white' : 'text-brand-green'
            }`}
          >
            <RefreshCw className="w-3 h-3" aria-hidden="true" />
            Retry
          </button>
        )}
      </div>
    );
  }

  if (!resolvedSrc) return null;

  return (
    <div className="relative overflow-hidden rounded-lg">
      {onOpenPreview ? (
        <button
          type="button"
          onClick={() => onOpenPreview(resolvedSrc)}
          aria-label="View attached image full size"
          className="block cursor-zoom-in focus:outline-none focus:ring-2 focus:ring-brand-yellow rounded-lg overflow-hidden"
        >
          <img
            src={resolvedSrc}
            alt="Chat photo attachment"
            onError={handleImageError}
            className="max-h-60 w-auto max-w-full rounded-lg object-cover block"
          />
        </button>
      ) : (
        <img
          src={resolvedSrc}
          alt="Chat photo attachment"
          onError={handleImageError}
          className="max-h-60 w-auto max-w-full rounded-lg object-cover block"
        />
      )}
      {isSending && (
        <div className="absolute inset-0 bg-black/35 flex items-center justify-center">
          <Loader2 className="w-5 h-5 text-white animate-spin" aria-hidden="true" />
        </div>
      )}
    </div>
  );
}
