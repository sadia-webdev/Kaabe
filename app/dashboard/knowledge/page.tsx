import {
  Card,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

import { FileText } from "lucide-react";
import { KnowledgeUploader } from "./knowledge-uploader";
import { KnowledgeDocuments } from "./knowledge-documents";

export default function KnowledgePage() {
  return (
    <main className='mx-auto w-full min-w-0 max-w-5xl space-y-6 px-4 py-4 sm:space-y-8 sm:px-6 sm:py-6 lg:px-8'>
      {/* Header */}
      <div>
        <h1 className='text-2xl font-semibold tracking-tight'>
          Knowledge base
        </h1>

        <p className='mt-1 text-sm text-muted-foreground'>
          Manage the information Kaabe uses to answer your customers.
        </p>
      </div>

      {/* Upload */}
      <KnowledgeUploader />

      {/* Documents */}
      <KnowledgeDocuments />

      {/* Supported content */}
      <div>
        <h2 className='mb-4 text-sm font-medium'>What can you add?</h2>

        <div className='grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3'>
          <Card>
            <CardHeader>
              <FileText className='mb-2 size-5 text-accent' />
              <CardTitle className='text-base'>Menus & Prices</CardTitle>
              <CardDescription>
                Products, services, prices, and packages.
              </CardDescription>
            </CardHeader>
          </Card>

          <Card>
            <CardHeader>
              <FileText className='mb-2 size-5 text-accent' />
              <CardTitle className='text-base'>Business Information</CardTitle>
              <CardDescription>
                Opening hours, location, contact details, and policies.
              </CardDescription>
            </CardHeader>
          </Card>

          <Card>
            <CardHeader>
              <FileText className='mb-2 size-5 text-accent' />
              <CardTitle className='text-base'>FAQs</CardTitle>
              <CardDescription>
                Common questions and answers from your customers.
              </CardDescription>
            </CardHeader>
          </Card>
        </div>
      </div>
    </main>
  );
}
