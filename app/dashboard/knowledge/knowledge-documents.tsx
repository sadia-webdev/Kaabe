"use client";

import {
  FileText,
  Loader2,
  CheckCircle2,
  AlertCircle,
  Clock,
  RefreshCw,
  Files,
  Trash2,
  Eye,
} from "lucide-react";

import {
  getBusinessDocuments,
  deleteDocument,
  getDocumentUrl,
} from "./actions";
import { useCallback, useEffect, useState } from "react";
import { Card, CardContent } from "@/components/ui/card";

type Documents = Awaited<ReturnType<typeof getBusinessDocuments>>;

const statusConfig = {
  pending: {
    label: "Pending",
    icon: Clock,
    className: "text-amber-600 bg-amber-500/10",
  },
  processing: {
    label: "Processing",
    icon: Loader2,
    className: "text-blue-600 bg-blue-500/10",
  },
  completed: {
    label: "Ready",
    icon: CheckCircle2,
    className: "text-green-600 bg-green-500/10",
  },
  failed: {
    label: "Failed",
    icon: AlertCircle,
    className: "text-destructive bg-destructive/10",
  },
};

export function KnowledgeDocuments() {
  const [documents, setDocuments] = useState<Documents>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [deleteError, setDeleteError] = useState("");

  const loadDocuments = useCallback(async () => {
    try {
      const result = await getBusinessDocuments();
      setDocuments(result);
      setError("");
    } catch {
      setError("Unable to load your documents.");
    } finally {
      setLoading(false);
    }
  }, []);

  const hasActiveDocuments = documents.some(
    (doc) => doc.status === "pending" || doc.status === "processing",
  );

  useEffect(() => {
    let cancelled = false;

    const fetchDocuments = async () => {
      try {
        const result = await getBusinessDocuments();

        if (!cancelled) {
          setDocuments(result);
          setError("");
        }
      } catch {
        if (!cancelled) {
          setError("Unable to load your documents.");
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    };

    // Initial fetch
    fetchDocuments();

    // Automatic refresh
    const interval = setInterval(
      fetchDocuments,
      hasActiveDocuments ? 3000 : 15000,
    );

    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, [hasActiveDocuments]);
  const completed = documents.filter(
    (doc) => doc.status === "completed",
  ).length;

  const processing = documents.filter(
    (doc) => doc.status === "pending" || doc.status === "processing",
  ).length;

  const failed = documents.filter((doc) => doc.status === "failed").length;

  const handleDelete = async (documentId: string, documentName: string) => {
    const confirmed = window.confirm(
      `Are you sure you want to delete "${documentName}"? This cannot be undone.`,
    );

    if (!confirmed) return;

    setDeletingId(documentId);
    setDeleteError("");

    try {
      await deleteDocument(documentId);
      await loadDocuments();
    } catch (error) {
      setDeleteError(
        error instanceof Error ? error.message : "Unable to delete document.",
      );
    } finally {
      setDeletingId(null);
    }
  };

  const [viewingId, setViewingId] = useState<string | null>(null);

  const handleView = async (documentId: string) => {
    setViewingId(documentId);

    try {
      const url = await getDocumentUrl(documentId);
      window.open(url, "_blank", "noopener,noreferrer");
    } catch (error) {
      setDeleteError(
        error instanceof Error ? error.message : "Unable to open document.",
      );
    } finally {
      setViewingId(null);
    }
  };

  return (
    <section className='space-y-5'>
      {/* Statistics */}
      <div className='grid gap-4 sm:grid-cols-2 lg:grid-cols-4'>
        <StatCard
          label='Total documents'
          value={documents.length}
          icon={Files}
        />

        <StatCard label='Ready' value={completed} icon={CheckCircle2} />

        <StatCard label='Processing' value={processing} icon={Loader2} />

        <StatCard label='Failed' value={failed} icon={AlertCircle} />
      </div>

      {/* Document heading */}
      <div className='flex items-center justify-between gap-3'>
        <div>
          <h2 className='text-lg font-semibold'>Your documents</h2>
          <p className='text-sm text-muted-foreground'>
            Manage the information in your knowledge base.
          </p>
        </div>

        <button
          onClick={loadDocuments}
          disabled={loading}
          className='flex items-center gap-2 rounded-lg border px-3 py-2 text-sm hover:bg-muted'
        >
          <RefreshCw className={`size-4 ${loading ? "animate-spin" : ""}`} />
          Refresh
        </button>
      </div>

      {/* Loading */}
      {loading && documents.length === 0 && (
        <div className='flex justify-center py-12'>
          <Loader2 className='size-6 animate-spin text-muted-foreground' />
        </div>
      )}

      {/* Error */}
      {error && (
        <p className='rounded-lg bg-destructive/10 p-4 text-sm text-destructive'>
          {error}
        </p>
      )}

      {deleteError && (
        <p className='rounded-lg bg-destructive/10 p-4 text-sm text-destructive'>
          {deleteError}
        </p>
      )}

      {/* Empty state */}
      {!loading && !error && documents.length === 0 && (
        <Card className='border-dashed'>
          <CardContent className='flex flex-col items-center justify-center py-12 text-center'>
            <div className='mb-4 flex size-12 items-center justify-center rounded-xl bg-muted'>
              <Files className='size-6 text-muted-foreground' />
            </div>

            <h3 className='font-semibold'>No documents yet</h3>

            <p className='mt-1 max-w-sm text-sm text-muted-foreground'>
              Upload your first business document to start building your
              knowledge base.
            </p>
          </CardContent>
        </Card>
      )}

      {/* Documents */}
      {documents.length > 0 && (
        <Card className='overflow-hidden'>
          <CardContent className='p-0'>
            {documents.map((doc, index) => {
              const config =
                statusConfig[doc.status as keyof typeof statusConfig] ??
                statusConfig.pending;

              const StatusIcon = config.icon;

              return (
                <div
                  key={doc.id}
                  className={`flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between ${
                    index !== documents.length - 1 ? "border-b" : ""
                  }`}
                >
                  <div className='flex min-w-0 items-center gap-3'>
                    <div className='flex size-10 shrink-0 items-center justify-center rounded-lg bg-muted'>
                      <FileText className='size-5 text-muted-foreground' />
                    </div>

                    <div className='min-w-0'>
                      <p className='truncate text-sm font-medium'>{doc.name}</p>

                      <p className='mt-1 text-xs text-muted-foreground'>
                        PDF · {new Date(doc.createdAt).toLocaleDateString()}
                      </p>

                      {doc.status === "failed" && doc.errorMessage && (
                        <p className='mt-1 text-xs text-destructive'>
                          {doc.errorMessage}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className='flex items-center gap-2 pl-13 sm:pl-0'>
                    <span
                      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ${config.className}`}
                    >
                      <StatusIcon
                        className={`size-3.5 ${
                          doc.status === "processing" ? "animate-spin" : ""
                        }`}
                      />
                      {config.label}
                    </span>

                    <button
                      onClick={() => handleDelete(doc.id, doc.name)}
                      disabled={
                        deletingId === doc.id ||
                        doc.status === "pending" ||
                        doc.status === "processing" ||
                        doc.status === "deleting"
                      }
                      title='Delete document'
                      className='rounded-lg p-2 text-muted-foreground transition hover:bg-destructive/10 hover:text-destructive disabled:cursor-not-allowed disabled:opacity-40'
                    >
                      {deletingId === doc.id ? (
                        <Loader2 className='size-4 animate-spin' />
                      ) : (
                        <Trash2 className='size-4' />
                      )}
                    </button>

                    <button
                      onClick={() => handleView(doc.id)}
                      disabled={
                        viewingId === doc.id || doc.status === "deleting"
                      }
                      title='View PDF'
                      className='rounded-lg p-2 text-muted-foreground transition hover:bg-muted hover:text-foreground disabled:opacity-40'
                    >
                      {viewingId === doc.id ? (
                        <Loader2 className='size-4 animate-spin' />
                      ) : (
                        <Eye className='size-4' />
                      )}
                    </button>
                  </div>
                </div>
              );
            })}
          </CardContent>
        </Card>
      )}
    </section>
  );
}

function StatCard({
  label,
  value,
  icon: Icon,
}: {
  label: string;
  value: number;
  icon: React.ElementType;
}) {
  return (
    <Card>
      <CardContent className='flex items-center justify-between p-4'>
        <div>
          <p className='text-sm text-muted-foreground'>{label}</p>
          <p className='mt-1 text-2xl font-semibold tabular-nums'>{value}</p>
        </div>

        <div className='flex size-10 items-center justify-center rounded-lg bg-muted'>
          <Icon className='size-5 text-muted-foreground' />
        </div>
      </CardContent>
    </Card>
  );
}
