"use client";

import * as React from "react";
import { skipOptimization } from "@/lib/images";
import Image from "next/image";
import { ArrowLeft, ArrowRight, ImagePlus, Link2, Loader2, X } from "lucide-react";

import { Button } from "@/components/ui/button";
import { importProductImagesAction, uploadProductImagesAction } from "@/features/products/actions";
import { notify } from "@/lib/notify";
import { cn } from "@/lib/utils";

export type ManagedImage = { url: string; alt?: string | null };

/**
 * Gestion des images d'un produit :
 *  - glisser-déposer ou sélection de fichiers (plusieurs à la fois) ;
 *  - import depuis le lien d'une image fournisseur ;
 *  - réordonnancement par glisser-déposer (ou flèches, au clavier) ;
 *  - la première image est l'image principale.
 */
export function ImageManager({
  images,
  onChange,
}: {
  images: ManagedImage[];
  onChange: (images: ManagedImage[]) => void;
}) {
  const [uploading, setUploading] = React.useState(false);
  const [importing, setImporting] = React.useState(false);
  const [importUrl, setImportUrl] = React.useState("");
  const [importErrors, setImportErrors] = React.useState<string[]>([]);
  const [dragOver, setDragOver] = React.useState(false);
  const [dragIndex, setDragIndex] = React.useState<number | null>(null);
  const inputRef = React.useRef<HTMLInputElement>(null);

  // Référence à jour : les envois asynchrones ajoutent à la liste courante
  const imagesRef = React.useRef(images);
  imagesRef.current = images;

  async function upload(files: FileList | File[]) {
    const list = Array.from(files).filter((f) => f.type.startsWith("image/"));
    if (!list.length) return;
    setUploading(true);
    const fd = new FormData();
    list.forEach((f) => fd.append("files", f));
    try {
      const result = await uploadProductImagesAction(fd);
      notify(result);
      if (result.data) onChange([...imagesRef.current, ...result.data]);
    } finally {
      setUploading(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  /** Import de plusieurs liens (un par ligne). Les liens en échec restent dans le champ. */
  async function importFromUrl() {
    const urls = importUrl
      .split(/\s+/)
      .map((u) => u.trim())
      .filter(Boolean);
    if (!urls.length) return;
    setImporting(true);
    try {
      const result = await importProductImagesAction(urls);
      notify(result);
      if (result.data) {
        if (result.data.images.length) onChange([...imagesRef.current, ...result.data.images]);
        setImportUrl(result.data.failed.map((f) => f.url).join("\n"));
        setImportErrors(result.data.failed.map((f) => `${f.url.slice(0, 60)}… : ${f.reason}`));
      }
    } finally {
      setImporting(false);
    }
  }

  const move = (from: number, to: number) => {
    if (to < 0 || to >= images.length || from === to) return;
    const next = [...images];
    const [item] = next.splice(from, 1);
    next.splice(to, 0, item!);
    onChange(next);
  };

  return (
    <div className="space-y-5">
      {images.length > 0 && (
        <ul className="grid grid-cols-3 gap-3 sm:grid-cols-4 xl:grid-cols-6" aria-label="Images du produit">
          {images.map((img, i) => (
            <li
              key={img.url}
              draggable
              onDragStart={() => setDragIndex(i)}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                e.stopPropagation();
                if (dragIndex !== null) move(dragIndex, i);
                setDragIndex(null);
              }}
              onDragEnd={() => setDragIndex(null)}
              className={cn(
                "group relative cursor-grab active:cursor-grabbing",
                dragIndex === i && "opacity-40",
              )}
            >
              <div className="relative aspect-[4/5] bg-secondary">
                <Image
                  src={img.url}
                  alt={img.alt ?? ""}
                  fill
                  sizes="160px"
                  unoptimized={skipOptimization(img.url)}
                  className="object-cover"
                />
              </div>
              {i === 0 && (
                <span className="eyebrow absolute left-1.5 top-1.5 bg-card px-1.5 py-0.5 text-[0.55rem]">
                  Principale
                </span>
              )}
              <button
                type="button"
                onClick={() => onChange(images.filter((_, j) => j !== i))}
                className="absolute right-1.5 top-1.5 bg-card p-1 opacity-80 hover:opacity-100"
                aria-label={`Retirer l'image ${i + 1}`}
              >
                <X className="size-3.5" />
              </button>
              <div className="mt-1 flex justify-between">
                <button
                  type="button"
                  onClick={() => move(i, i - 1)}
                  disabled={i === 0}
                  className="p-1 disabled:opacity-20"
                  aria-label="Déplacer à gauche"
                >
                  <ArrowLeft className="size-3.5" />
                </button>
                <span className="text-xs tabular-nums text-muted-foreground">{i + 1}</span>
                <button
                  type="button"
                  onClick={() => move(i, i + 1)}
                  disabled={i === images.length - 1}
                  className="p-1 disabled:opacity-20"
                  aria-label="Déplacer à droite"
                >
                  <ArrowRight className="size-3.5" />
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}

      <div
        onDragOver={(e) => {
          if (dragIndex !== null) return;
          e.preventDefault();
          setDragOver(true);
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(e) => {
          if (dragIndex !== null) return;
          e.preventDefault();
          setDragOver(false);
          void upload(e.dataTransfer.files);
        }}
        className={cn(
          "flex flex-col items-center justify-center gap-3 border border-dashed border-foreground/30 px-6 py-8 text-center transition-colors",
          dragOver && "border-foreground bg-secondary",
        )}
      >
        {uploading ? (
          <Loader2 className="size-6 animate-spin stroke-[1.25]" />
        ) : (
          <ImagePlus className="size-6 stroke-[1.25]" />
        )}
        <p className="text-sm">
          {uploading ? "Traitement des images…" : "Glissez vos photos ici"}
          <span className="block text-xs text-muted-foreground">
            JPEG, PNG, WebP · 10 Mo max · recadrées automatiquement en 4:5
          </span>
        </p>
        <input
          ref={inputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp,image/avif"
          multiple
          className="sr-only"
          id="product-images-input"
          onChange={(e) => e.target.files && void upload(e.target.files)}
        />
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={uploading}
          onClick={() => inputRef.current?.click()}
        >
          Choisir des fichiers
        </Button>
      </div>

      <div className="space-y-3">
        <label className="block">
          <span className="eyebrow mb-1 flex items-center gap-1.5 text-muted-foreground">
            <Link2 className="size-3" /> Importer depuis des liens fournisseur (un par ligne, 12 max.)
          </span>
          <textarea
            value={importUrl}
            onChange={(e) => setImportUrl(e.target.value)}
            rows={3}
            placeholder={"https://fournisseur.com/photo-1.jpg\nhttps://fournisseur.com/photo-2.jpg"}
            className="w-full border border-foreground/20 bg-transparent p-2 font-mono text-xs focus-visible:border-foreground focus-visible:outline-none"
          />
        </label>
        {importErrors.length > 0 && (
          <ul className="space-y-0.5 text-xs text-destructive" aria-live="polite">
            {importErrors.map((e) => (
              <li key={e}>{e}</li>
            ))}
          </ul>
        )}
        <Button
          type="button"
          variant="outline"
          size="sm"
          loading={importing}
          disabled={!importUrl.trim()}
          onClick={() => void importFromUrl()}
        >
          Importer les images
        </Button>
      </div>
      <p className="text-xs text-muted-foreground">
        N&apos;utilisez que des photos dont vous avez les droits (vos photos ou celles qu&apos;un fournisseur
        vous autorise à réutiliser).
      </p>
    </div>
  );
}
