-- CreateTable
CREATE TABLE "_ZoneUsers" (
    "A" TEXT NOT NULL,
    "B" TEXT NOT NULL
);

-- CreateIndex
CREATE UNIQUE INDEX "_ZoneUsers_AB_unique" ON "_ZoneUsers"("A", "B");

-- CreateIndex
CREATE INDEX "_ZoneUsers_B_index" ON "_ZoneUsers"("B");

-- AddForeignKey
ALTER TABLE "DeviceStatus" ADD CONSTRAINT "DeviceStatus_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_ZoneUsers" ADD CONSTRAINT "_ZoneUsers_A_fkey" FOREIGN KEY ("A") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_ZoneUsers" ADD CONSTRAINT "_ZoneUsers_B_fkey" FOREIGN KEY ("B") REFERENCES "Zone"("id") ON DELETE CASCADE ON UPDATE CASCADE;
