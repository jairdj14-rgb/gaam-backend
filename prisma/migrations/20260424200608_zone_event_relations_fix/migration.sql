-- CreateIndex
CREATE INDEX "ZoneEvent_userId_idx" ON "ZoneEvent"("userId");

-- CreateIndex
CREATE INDEX "ZoneEvent_zoneId_idx" ON "ZoneEvent"("zoneId");

-- AddForeignKey
ALTER TABLE "ZoneEvent" ADD CONSTRAINT "ZoneEvent_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ZoneEvent" ADD CONSTRAINT "ZoneEvent_zoneId_fkey" FOREIGN KEY ("zoneId") REFERENCES "Zone"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
