/*
  Warnings:

  - Added the required column `exercise_id` to the `workout_logs` table without a default value. This is not possible if the table is not empty.

*/
-- AlterTable
ALTER TABLE "workout_logs" ADD COLUMN     "exercise_id" INTEGER NOT NULL;
