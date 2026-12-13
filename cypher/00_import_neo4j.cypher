// 1. CONSTRAINTS (Agar impor cepat & tidak duplikat)
CREATE CONSTRAINT IF NOT EXISTS FOR (p:Patient) REQUIRE p.patientId IS UNIQUE;
CREATE CONSTRAINT IF NOT EXISTS FOR (v:Visit) REQUIRE v.visitId IS UNIQUE;
CREATE CONSTRAINT IF NOT EXISTS FOR (r:RoomUnit) REQUIRE r.unitId IS UNIQUE;
CREATE CONSTRAINT IF NOT EXISTS FOR (d:Doctor) REQUIRE d.doctorId IS UNIQUE;
CREATE CONSTRAINT IF NOT EXISTS FOR (pr:Prescription) REQUIRE pr.prescId IS UNIQUE;
CREATE CONSTRAINT IF NOT EXISTS FOR (dr:Drug) REQUIRE dr.drugId IS UNIQUE;
CREATE CONSTRAINT IF NOT EXISTS FOR (s:Supplier) REQUIRE s.supplierId IS UNIQUE;
CREATE CONSTRAINT IF NOT EXISTS FOR (c:DrugCategory) REQUIRE c.catCode IS UNIQUE;
CREATE CONSTRAINT IF NOT EXISTS FOR (i:Ingredient) REQUIRE i.ingrId IS UNIQUE;
CREATE CONSTRAINT IF NOT EXISTS FOR (ds:Disease) REQUIRE ds.icdCode IS UNIQUE;

// 2. IMPORT NODES + SUB-LABELS
LOAD CSV WITH HEADERS FROM 'file:///patients.csv' AS row
MERGE (p:Patient {patientId: row.patientId})
SET p.gender = row.gender, p.age = toInteger(row.age)
FOREACH (_ IN CASE WHEN toBoolean(row.isElderly) THEN [1] ELSE [] END | SET p:Elderly)
FOREACH (_ IN CASE WHEN NOT toBoolean(row.isElderly) THEN [1] ELSE [] END | SET p:Adult);

LOAD CSV WITH HEADERS FROM 'file:///visits.csv' AS row
MERGE (v:Visit {visitId: row.visitId})
SET v.admitDate = row.admitDate, v.insurance = row.insurance
FOREACH (_ IN CASE WHEN toBoolean(row.isEmergency) THEN [1] ELSE [] END | SET v:Emergency)
FOREACH (_ IN CASE WHEN NOT toBoolean(row.isEmergency) THEN [1] ELSE [] END | SET v:Inpatient)
WITH v, row
MATCH (p:Patient {patientId: row.patientId})
MERGE (p)-[:HAD_VISIT]->(v);

LOAD CSV WITH HEADERS FROM 'file:///room_units.csv' AS row
MERGE (r:RoomUnit {unitId: row.unitId})
SET r.roomName = row.roomName, r.capacity = toInteger(row.capacity);

LOAD CSV WITH HEADERS FROM 'file:///visit_room.csv' AS row
MATCH (v:Visit {visitId: row.visitId})
MATCH (r:RoomUnit {unitId: row.unitId})
MERGE (v)-[:TREATED_AT]->(r);

LOAD CSV WITH HEADERS FROM 'file:///diseases.csv' AS row
MERGE (ds:Disease {icdCode: row.icdCode})
SET ds.diseaseName = row.diseaseName
FOREACH (_ IN CASE WHEN toBoolean(row.isChronic) THEN [1] ELSE [] END | SET ds:Chronic)
FOREACH (_ IN CASE WHEN NOT toBoolean(row.isChronic) THEN [1] ELSE [] END | SET ds:Acute);

LOAD CSV WITH HEADERS FROM 'file:///visit_disease.csv' AS row
MATCH (v:Visit {visitId: row.visitId})
MATCH (ds:Disease {icdCode: row.icdCode})
MERGE (v)-[rel:DIAGNOSED_WITH]->(ds)
SET rel.isPrimary = toBoolean(row.isPrimary);

LOAD CSV WITH HEADERS FROM 'file:///doctors.csv' AS row
MERGE (doc:Doctor {doctorId: row.doctorId})
SET doc.name = row.name, doc.department = row.department;

LOAD CSV WITH HEADERS FROM 'file:///drug_categories.csv' AS row
MERGE (c:DrugCategory {catCode: row.catCode})
SET c.catName = row.catName, c.level = toInteger(row.level);

LOAD CSV WITH HEADERS FROM 'file:///drug_categories.csv' AS row
WITH row WHERE row.parentCode <> ''
MATCH (child:DrugCategory {catCode: row.catCode})
MATCH (parent:DrugCategory {catCode: row.parentCode})
MERGE (child)-[:SUBCATEGORY_OF]->(parent);

LOAD CSV WITH HEADERS FROM 'file:///ingredients.csv' AS row
MERGE (i:Ingredient {ingrId: row.ingrId})
SET i.genericName = row.genericName, i.code = row.code
WITH i, row
MATCH (c:DrugCategory {catCode: row.catCode})
MERGE (i)-[:IN_CATEGORY]->(c);

LOAD CSV WITH HEADERS FROM 'file:///drugs.csv' AS row
MERGE (d:Drug {drugId: row.drugId})
SET d.name = row.name, d.stock = toInteger(row.stock), d.price = toFloat(row.price)
FOREACH (_ IN CASE WHEN toBoolean(row.isCovered) THEN [1] ELSE [] END | SET d:Covered)
FOREACH (_ IN CASE WHEN NOT toBoolean(row.isCovered) THEN [1] ELSE [] END | SET d:Uncovered)
FOREACH (_ IN CASE WHEN toBoolean(row.isGeneric) THEN [1] ELSE [] END | SET d:Generic)
FOREACH (_ IN CASE WHEN NOT toBoolean(row.isGeneric) THEN [1] ELSE [] END | SET d:Branded);

LOAD CSV WITH HEADERS FROM 'file:///suppliers.csv' AS row
MERGE (s:Supplier {supplierId: row.supplierId})
SET s.company = row.company, s.city = row.city;

// 3. IMPORT RELATIONSHIPS + PROPERTIES
LOAD CSV WITH HEADERS FROM 'file:///drug_supplier.csv' AS row
MATCH (d:Drug {drugId: row.drugId})
MATCH (s:Supplier {supplierId: row.supplierId})
MERGE (d)-[rel:SUPPLIED_BY]->(s)
SET rel.leadTimeDays = toInteger(row.leadTimeDays),
    rel.supplyPrice = toFloat(row.supplyPrice);

LOAD CSV WITH HEADERS FROM 'file:///drug_ingredient.csv' AS row
MATCH (d:Drug {drugId: row.drugId})
MATCH (i:Ingredient {ingrId: row.ingrId})
MERGE (d)-[rel:MADE_OF]->(i)
SET rel.strengthMg = toFloat(row.strengthMg);

LOAD CSV WITH HEADERS FROM 'file:///prescriptions.csv' AS row
MERGE (pr:Prescription {prescId: row.prescId})
SET pr.dose = row.dose, pr.route = row.route, pr.date = row.date
WITH pr, row
MATCH (v:Visit {visitId: row.visitId})
MATCH (doc:Doctor {doctorId: row.doctorId})
MERGE (v)-[:GIVEN_PRESCRIPTION]->(pr)
MERGE (pr)-[:WRITTEN_BY]->(doc);

LOAD CSV WITH HEADERS FROM 'file:///prescription_drug.csv' AS row
MATCH (pr:Prescription {prescId: row.prescId})
MATCH (d:Drug {drugId: row.drugId})
MERGE (pr)-[rel:CONTAINS_DRUG]->(d)
SET rel.startTime = row.startTime,
    rel.stopTime = row.stopTime,
    rel.durationDays = toFloat(row.durationDays);

LOAD CSV WITH HEADERS FROM 'file:///ingredient_clashes.csv' AS row
MATCH (i1:Ingredient {ingrId: row.ingrIdA})
MATCH (i2:Ingredient {ingrId: row.ingrIdB})
MERGE (i1)-[rel:CLASHES_WITH]->(i2)
SET rel.level = row.level;

LOAD CSV WITH HEADERS FROM 'file:///ingredient_treats.csv' AS row
MATCH (i:Ingredient {ingrId: row.ingrId})
MATCH (ds:Disease {icdCode: row.icdCode})
MERGE (i)-[:TREATS]->(ds);

LOAD CSV WITH HEADERS FROM 'file:///ingredient_unsafe.csv' AS row
MATCH (i:Ingredient {ingrId: row.ingrId})
MATCH (ds:Disease {icdCode: row.icdCode})
MERGE (i)-[:UNSAFE_FOR]->(ds);