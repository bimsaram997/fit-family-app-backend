-- CreateTable
CREATE TABLE "manual_plan_images" (
    "id" SERIAL NOT NULL,
    "manual_plan_id" INTEGER NOT NULL,
    "image_key" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "manual_plan_images_pkey" PRIMARY KEY ("id")
);

-- AddForeignKey
ALTER TABLE "manual_plan_images" ADD CONSTRAINT "manual_plan_images_manual_plan_id_fkey" FOREIGN KEY ("manual_plan_id") REFERENCES "manual_plans"("id") ON DELETE CASCADE ON UPDATE CASCADE;
