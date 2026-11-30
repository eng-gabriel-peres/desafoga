-- CreateTable
CREATE TABLE "compras_pensadas" (
    "id" TEXT NOT NULL,
    "pessoaId" TEXT NOT NULL,
    "item" TEXT NOT NULL,
    "tipo" TEXT NOT NULL,
    "valor" INTEGER NOT NULL,
    "parcelas" INTEGER NOT NULL DEFAULT 1,
    "taxaMensal" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "necessidade" TEXT,
    "veredito" TEXT NOT NULL,
    "decisao" TEXT,
    "metaId" TEXT,
    "compraId" TEXT,
    "lembrarEm" DATE,
    "criadaEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "decididaEm" TIMESTAMP(3),

    CONSTRAINT "compras_pensadas_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "compras_pensadas_pessoaId_criadaEm_idx" ON "compras_pensadas"("pessoaId", "criadaEm");

-- AddForeignKey
ALTER TABLE "compras_pensadas" ADD CONSTRAINT "compras_pensadas_pessoaId_fkey" FOREIGN KEY ("pessoaId") REFERENCES "pessoas"("id") ON DELETE CASCADE ON UPDATE CASCADE;

