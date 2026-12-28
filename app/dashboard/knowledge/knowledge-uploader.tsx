"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import {
  Upload,
  FileText,
  Loader2,
  CheckCircle2,
  AlertCircle,
  Clock,
  X,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";

import { uploadDocument, getDocumentStatus, type UploadState } from "./actions";

type DocumentStatus = NonNullable<
  Awaited<ReturnType<typeof getDocumentStatus>>
>;

const initialState: UploadState = {
  status: "idle",
};

export function KnowledgeUploader() {
  const [state, formAction, isPending] = useActionState(
    uploadDocument,
    initialState,
  );

  const [documentStatus, setDocumentStatus] = useState<DocumentStatus | null>(
    null,
  );

  const [pollingError, setPollingError] = useState("");

  const fileInputRef = useRef<HTMLInputElement>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const handleFile = (file: File | undefined) => {
    if (!file) return;

    if (file.type !== "application/pdf") {
      setPollingError("Please select a PDF file.");
      return;
    }

    if (fileInputRef.current) {
      const dataTransfer = new DataTransfer();
      dataTransfer.items.add(file);
      fileInputRef.current.files = dataTransfer.files;
    }

    setSelectedFile(file);
    setPollingError("");
  };

  useEffect(() => {
    if (state.status !== "queued" || !state.documentId) {
      return;
    }

    let cancelled = false;
    let timeout: ReturnType<typeof setTimeout>;

    async function checkStatus() {
      try {
        const result = await getDocumentStatus(state.documentId!);

        if (cancelled) return;

        if (!result) {
          setPollingError("Document could not be found.");
          return;
        }

        setDocumentStatus(result);

        if (result.status === "pending" || result.status === "processing") {
          timeout = setTimeout(checkStatus, 2000);
        }
      } catch {
        if (!cancelled) {
          setPollingError("Unable to check processing status.");
          timeout = setTimeout(checkStatus, 4000);
        }
      }
    }

    checkStatus();

    return () => {
      cancelled = true;
      clearTimeout(timeout);
    };
  }, [state.status, state.documentId]);

  const currentStatus = documentStatus?.status ?? "pending";

  const statusDetails = {
    pending: {
      label: "Waiting to process",
      description: "Your document is queued for processing.",
      icon: Clock,
      color: "text-amber-600",
    },
    processing: {
      label: "Processing document",
      description:
        "Kaabe is extracting information and adding it to your knowledge base.",
      icon: Loader2,
      color: "text-blue-600",
    },
    completed: {
      label: "Knowledge ready",
      description: "Your document has been processed successfully.",
      icon: CheckCircle2,
      color: "text-green-600",
    },
    failed: {
      label: "Processing failed",
      description:
        documentStatus?.errorMessage ||
        "Something went wrong while processing your document.",
      icon: AlertCircle,
      color: "text-destructive",
    },
  };

  const details =
    statusDetails[currentStatus as keyof typeof statusDetails] ??
    statusDetails.pending;

  const StatusIcon = details.icon;

  return (
    <div className='space-y-6'>
      <form
        action={formAction}
        onDragOver={(e) => {
          e.preventDefault();
          e.stopPropagation();
          setIsDragging(true);
        }}
        onDragLeave={(e) => {
          e.preventDefault();
          if (!e.currentTarget.contains(e.relatedTarget as Node)) {
            setIsDragging(false);
          }
        }}
        onDrop={(e) => {
          e.preventDefault();
          e.stopPropagation();
          setIsDragging(false);
          handleFile(e.dataTransfer.files[0]);
        }}
      >
        <Card className='border-dashed'>
          <CardContent className='flex  flex-col items-center justify-center px-4 py-8 text-center  sm:px-6'>
            <div className='mb-5 flex size-14 items-center justify-center rounded-xl bg-muted'>
              <FileText className='size-7 text-muted-foreground' />
            </div>

            <h2 className='text-base font-semibold sm:text-lg'>
              Upload your business knowledge
            </h2>

            <p className='mt-2 max-w-md text-sm leading-6 text-muted-foreground'>
              Upload a PDF containing your menu, services, policies, FAQs, or
              other business information.
            </p>

            <div className='mt-6 w-full max-w-sm'>
              <input
                ref={fileInputRef}
                type='file'
                name='file'
                accept='application/pdf'
                required
                disabled={isPending}
                className='hidden'
                onChange={(e) => {
                  setSelectedFile(e.target.files?.[0] ?? null);
                }}
              />

              <div
                onClick={() => fileInputRef.current?.click()}
                className={`mt-6 flex w-full cursor-pointer flex-col items-center rounded-xl border-2 border-dashed p-5 transition-colors sm:p-6 ${
                  isDragging
                    ? "border-primary bg-muted"
                    : "hover:border-primary hover:bg-muted/50"
                }`}
              >
                <Upload className='mb-3 size-8 text-muted-foreground' />

                <p className='text-sm font-medium'>Click to choose a PDF</p>

                <p className='mt-1 text-xs text-muted-foreground'>
                  PDF files only
                </p>
              </div>

              {selectedFile && (
                <div className='mt-4 flex w-full max-w-sm min-w-0 items-center gap-2 rounded-lg border p-3 sm:gap-3'>
                  <FileText className='size-5 shrink-0 text-primary' />

                  <div className='min-w-0 flex-1 text-left'>
                    <p className='truncate text-sm font-medium'>
                      {selectedFile.name}
                    </p>
                    <p className='text-xs text-muted-foreground'>
                      {(selectedFile.size / 1024 / 1024).toFixed(2)} MB
                    </p>
                  </div>

                  <button
                    type='button'
                    disabled={isPending}
                    onClick={() => {
                      if (fileInputRef.current) {
                        fileInputRef.current.value = "";
                      }
                      setSelectedFile(null);
                    }}
                    className='text-muted-foreground hover:text-destructive'
                  >
                    <X className='size-4' />
                  </button>
                </div>
              )}
            </div>

            <Button
              type='submit'
              disabled={isPending}
              className='mt-6 w-full sm:w-auto bg-accent hover:bg-accent/80'
            >
              {isPending ? (
                <>
                  <Loader2 className='mr-2 size-4 animate-spin' />
                  Uploading...
                </>
              ) : (
                <>
                  <Upload className='mr-2 size-4' />
                  Upload document
                </>
              )}
            </Button>

            {state.status === "error" && (
              <p className='mt-4 text-sm text-destructive'>{state.message}</p>
            )}
          </CardContent>
        </Card>
      </form>

      {state.status === "queued" && (
        <Card>
          <CardContent className='flex items-start gap-3 p-4 sm:gap-4 sm:p-5'>
            <div className='flex size-10 shrink-0 items-center justify-center rounded-lg bg-muted'>
              <StatusIcon
                className={`size-5 ${details.color} ${
                  currentStatus === "processing" ? "animate-spin" : ""
                }`}
              />
            </div>

            <div className='min-w-0 flex-1'>
              <h3 className='font-semibold'>{details.label}</h3>

              <p className='mt-1 text-sm text-muted-foreground'>
                {details.description}
              </p>

              {pollingError && (
                <p className='mt-2 text-sm text-destructive'>{pollingError}</p>
              )}

              {documentStatus?.status === "completed" && (
                <p className='mt-2 text-xs text-muted-foreground'>
                  Your knowledge is now available to Kaabe.
                </p>
              )}
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
