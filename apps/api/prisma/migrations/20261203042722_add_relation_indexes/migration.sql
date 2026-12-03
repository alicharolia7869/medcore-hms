-- CreateIndex
CREATE INDEX "Appointment_createdById_idx" ON "Appointment"("createdById");

-- CreateIndex
CREATE INDEX "InventoryTransaction_performedById_idx" ON "InventoryTransaction"("performedById");

-- CreateIndex
CREATE INDEX "Invoice_createdById_idx" ON "Invoice"("createdById");

-- CreateIndex
CREATE INDEX "LabOrder_technicianId_idx" ON "LabOrder"("technicianId");

-- CreateIndex
CREATE INDEX "LabOrder_approvedById_idx" ON "LabOrder"("approvedById");

-- CreateIndex
CREATE INDEX "LabResult_performedById_idx" ON "LabResult"("performedById");

-- CreateIndex
CREATE INDEX "MedicalRecord_createdById_idx" ON "MedicalRecord"("createdById");

-- CreateIndex
CREATE INDEX "Patient_registeredById_idx" ON "Patient"("registeredById");

-- CreateIndex
CREATE INDEX "Payment_createdById_idx" ON "Payment"("createdById");

-- CreateIndex
CREATE INDEX "Prescription_createdById_idx" ON "Prescription"("createdById");

-- CreateIndex
CREATE INDEX "Prescription_dispensedById_idx" ON "Prescription"("dispensedById");

-- CreateIndex
CREATE INDEX "PrescriptionItem_medicineId_idx" ON "PrescriptionItem"("medicineId");
