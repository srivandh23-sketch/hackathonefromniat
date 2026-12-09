/**
 * Fictional DEMO DATA dataset for RLS WORKERS.
 * Covers: users, supplies, requests, reliefCentres, volunteers, hazards,
 * vehicles, deliveryOrders, alerts, communityReports, and preparedness checklist.
 * Privacy rule: zero personal phone numbers, emails, or exact home addresses are stored.
 */
export function createDemoDataset() {
  return {
    users: [
      { id: 'USR-PUB', label: 'Public Observer (DEMO)', role: 'Public' },
      { id: 'USR-VOL', label: 'Volunteer Driver #12 (DEMO)', role: 'Volunteer' },
      { id: 'USR-SUP', label: 'Regional Depot Manager (DEMO)', role: 'Supplier' },
      { id: 'USR-CRD', label: 'Ops Coordinator (DEMO)', role: 'Coordinator' },
      { id: 'USR-ADM', label: 'System Admin (DEMO)', role: 'Admin' }
    ],
    reliefCentres: [
      {
        id: 'RC-01',
        name: 'Velachery Civic Shelter (DEMO)',
        area: 'Velachery Sector',
        publicAddress: 'Velachery Bus Terminus Civic Complex',
        facilities: ['Drinking Water', 'Dry Rations', 'First Aid Desk'],
        accessibility: 'Step-free ramp and ground-floor washrooms',
        verified: true,
        lat: 12.9785,
        lng: 80.2206,
        capacity: 450,
        occupancy: 290,
        status: 'Open',
        updatedAt: '10:15 IST'
      },
      {
        id: 'RC-02',
        name: 'Adyar Coastal Relief Hall (DEMO)',
        area: 'Adyar East',
        publicAddress: 'Adyar Signal Public Hall',
        facilities: ['Drinking Water', 'Medical Aid', 'Backup Power'],
        accessibility: 'Accessible entrance and wide corridor',
        verified: true,
        lat: 13.0067,
        lng: 80.2565,
        capacity: 320,
        occupancy: 185,
        status: 'Open',
        updatedAt: '10:08 IST'
      },
      {
        id: 'RC-03',
        name: 'Tambaram Municipal Hall (DEMO)',
        area: 'Tambaram',
        publicAddress: 'Tambaram Municipal Ground Gate',
        facilities: ['Community Kitchen', 'Drinking Water', 'Clothing Bank'],
        accessibility: 'Ground-level hall with tactile signage',
        verified: true,
        lat: 12.9249,
        lng: 80.1000,
        capacity: 600,
        occupancy: 215,
        status: 'Open',
        updatedAt: '09:50 IST'
      },
      {
        id: 'RC-04',
        name: 'Anna Nagar Community Hub (DEMO)',
        area: 'Anna Nagar',
        publicAddress: 'Anna Nagar West Extension Hall',
        facilities: ['Drinking Water', 'Waiting Area'],
        accessibility: 'Ground-floor entry (ramp pending check)',
        verified: false,
        lat: 13.0850,
        lng: 80.2101,
        capacity: 400,
        occupancy: 120,
        status: 'Open',
        updatedAt: '09:35 IST'
      }
    ],
    supplies: [
      { id: 'SUP-01', itemKey: 'water_packs', itemName: 'Clean Water Packs (DEMO)', category: 'Water', supplierId: 'DEP-A', supplierName: 'Guindy Logistics Hub (DEMO)', supplierArea: 'Guindy', lat: 13.0067, lng: 80.2206, totalStock: 140, reservedStock: 20, updatedAt: '10:15 IST' },
      { id: 'SUP-02', itemKey: 'food_kits', itemName: 'Emergency Food Kits (DEMO)', category: 'Food', supplierId: 'DEP-A', supplierName: 'Guindy Logistics Hub (DEMO)', supplierArea: 'Guindy', lat: 13.0067, lng: 80.2206, totalStock: 95, reservedStock: 10, updatedAt: '10:12 IST' },
      { id: 'SUP-03', itemKey: 'water_packs', itemName: 'Clean Water Packs (DEMO)', category: 'Water', supplierId: 'DEP-B', supplierName: 'T. Nagar Central Depot (DEMO)', supplierArea: 'T. Nagar', lat: 13.0418, lng: 80.2341, totalStock: 220, reservedStock: 0, updatedAt: '10:05 IST' },
      { id: 'SUP-04', itemKey: 'med_kits', itemName: 'First Aid Kits (DEMO)', category: 'First Aid', supplierId: 'DEP-B', supplierName: 'T. Nagar Central Depot (DEMO)', supplierArea: 'T. Nagar', lat: 13.0418, lng: 80.2341, totalStock: 85, reservedStock: 0, updatedAt: '09:55 IST' },
      { id: 'SUP-05', itemKey: 'water_packs', itemName: 'Clean Water Packs (DEMO)', category: 'Water', supplierId: 'DEP-C', supplierName: 'Perungudi South Warehouse (DEMO)', supplierArea: 'Perungudi', lat: 12.9611, lng: 80.2417, totalStock: 35, reservedStock: 15, updatedAt: '10:18 IST' },
      { id: 'SUP-06', itemKey: 'food_kits', itemName: 'Emergency Food Kits (DEMO)', category: 'Food', supplierId: 'DEP-C', supplierName: 'Perungudi South Warehouse (DEMO)', supplierArea: 'Perungudi', lat: 12.9611, lng: 80.2417, totalStock: 18, reservedStock: 0, updatedAt: '09:50 IST' },
      { id: 'SUP-07', itemKey: 'med_kits', itemName: 'First Aid Kits (DEMO)', category: 'First Aid', supplierId: 'DEP-C', supplierName: 'Perungudi South Warehouse (DEMO)', supplierArea: 'Perungudi', lat: 12.9611, lng: 80.2417, totalStock: 12, reservedStock: 0, updatedAt: '09:50 IST' },
      { id: 'SUP-08', itemKey: 'clothes_kits', itemName: 'Warm Clothes & Blankets (DEMO)', category: 'Clothes', supplierId: 'DEP-D', supplierName: 'Anna Nagar Reserve Depot (DEMO)', supplierArea: 'Anna Nagar', lat: 13.0850, lng: 80.2101, totalStock: 120, reservedStock: 0, updatedAt: '09:40 IST' },
      { id: 'SUP-09', itemKey: 'clothes_kits', itemName: 'Warm Clothes & Blankets (DEMO)', category: 'Clothes', supplierId: 'DEP-A', supplierName: 'Guindy Logistics Hub (DEMO)', supplierArea: 'Guindy', lat: 13.0067, lng: 80.2206, totalStock: 40, reservedStock: 0, updatedAt: '09:42 IST' },
      { id: 'SUP-10', itemKey: 'water_packs', itemName: 'Clean Water Packs (DEMO)', category: 'Water', supplierId: 'DEP-D', supplierName: 'Anna Nagar Reserve Depot (DEMO)', supplierArea: 'Anna Nagar', lat: 13.0850, lng: 80.2101, totalStock: 260, reservedStock: 0, updatedAt: '09:40 IST' }
    ],
    requests: [
      {
        id: 'REQ-101',
        itemKey: 'water_packs',
        itemName: 'Clean Water Packs',
        category: 'Water',
        qty: 55,
        priority: 'High',
        area: 'Velachery Approx. Zone (DEMO)',
        landmark: 'Near Velachery Bus Terminus',
        description: 'Drinking water packets needed for local shelter cluster.',
        lat: 12.9815,
        lng: 80.2180,
        approxRadiusKm: 0.7,
        createdAt: '09:45 IST'
      },
      {
        id: 'REQ-102',
        itemKey: 'med_kits',
        itemName: 'First Aid Kits',
        category: 'First Aid',
        qty: 30,
        priority: 'High',
        area: 'Adyar Approx. Zone (DEMO)',
        landmark: 'Adyar Signal Public Square',
        description: 'Basic dressing and antiseptic kits for relief post.',
        lat: 13.0110,
        lng: 80.2520,
        approxRadiusKm: 0.6,
        createdAt: '10:02 IST'
      },
      {
        id: 'REQ-103',
        itemKey: 'food_kits',
        itemName: 'Emergency Food Kits',
        category: 'Food',
        qty: 45,
        priority: 'Medium',
        area: 'Tambaram East Approx. Zone (DEMO)',
        landmark: 'Municipal Ground Gate',
        description: 'Dry rations and ready-to-eat packets.',
        lat: 12.9310,
        lng: 80.1250,
        approxRadiusKm: 0.85,
        createdAt: '10:20 IST'
      },
      {
        id: 'REQ-104',
        itemKey: 'clothes_kits',
        itemName: 'Warm Clothes & Blankets',
        category: 'Clothes',
        qty: 190,
        priority: 'Low',
        area: 'Perungudi Approx. Zone (DEMO)',
        landmark: 'OMR Community Hall',
        description: 'Dry clothing sets for rain-affected households (demonstrates regional shortage alert).',
        lat: 12.9640,
        lng: 80.2440,
        approxRadiusKm: 0.75,
        createdAt: '10:28 IST'
      }
    ],
    volunteers: [
      {
        id: 'VOL-01',
        codename: 'Volunteer Unit V-12 (DEMO)',
        serviceArea: 'Guindy - Velachery Corridor',
        supportCategory: 'Transport & Delivery',
        verified: true,
        availability: 'Available',
        lat: 12.9960,
        lng: 80.2150,
        serviceRadiusKm: 2.2
      },
      {
        id: 'VOL-02',
        codename: 'Volunteer Unit V-19 (DEMO)',
        serviceArea: 'Adyar - T. Nagar Sector',
        supportCategory: 'First Aid Support',
        verified: true,
        availability: 'Available',
        lat: 13.0250,
        lng: 80.2430,
        serviceRadiusKm: 2.0
      },
      {
        id: 'VOL-03',
        codename: 'Volunteer Unit V-24 (DEMO)',
        serviceArea: 'Perungudi - OMR Zone',
        supportCategory: 'Shelter Logistics',
        verified: false,
        availability: 'Standby',
        lat: 12.9620,
        lng: 80.2430,
        serviceRadiusKm: 1.8
      }
    ],
    hazards: [
      {
        id: 'HAZ-1',
        name: 'Velachery Main Rd Floodwater (DEMO)',
        category: 'Flooded Road',
        description: 'Standing water reported along main approach road.',
        lat: 12.9935,
        lng: 80.2193,
        radiusKm: 0.65
      },
      {
        id: 'HAZ-2',
        name: 'Adyar Causeway Blocked (DEMO)',
        category: 'Blocked Bridge',
        description: 'Bridge inspection and traffic closure active.',
        lat: 13.0160,
        lng: 80.2380,
        radiusKm: 0.55
      }
    ],
    vehicles: [
      { id: 'VAN-01', label: 'Relief Van 01 (DEMO)', capacityUnits: 120, status: 'Idle', lat: 13.0067, lng: 80.2206 },
      { id: 'VAN-02', label: 'Relief Van 02 (DEMO)', capacityUnits: 150, status: 'Idle', lat: 13.0418, lng: 80.2341 },
      { id: 'TRK-03', label: 'Supply Truck 03 (DEMO)', capacityUnits: 300, status: 'Idle', lat: 13.0850, lng: 80.2101 }
    ],
    deliveryOrders: [
      {
        id: 'ORD-501',
        allocationId: 'ALLOC-REQ-101-DEP-A-501',
        requestId: 'REQ-101',
        supplyId: 'SUP-01',
        supplierId: 'DEP-A',
        supplierName: 'Guindy Logistics Hub (DEMO)',
        destinationArea: 'Velachery Approx. Zone (DEMO)',
        itemKey: 'water_packs',
        itemName: 'Clean Water Packs (DEMO)',
        qty: 20,
        status: 'COORDINATOR CONFIRMS',
        vehicleId: 'VAN-01',
        volunteerId: 'VOL-01',
        vehicleProgress: 0,
        avoidedHazards: ['Velachery Main Rd Floodwater (DEMO)'],
        waypoints: [
          { lat: 13.0067, lng: 80.2206 },
          { lat: 12.9990, lng: 80.2095 },
          { lat: 12.9870, lng: 80.2090 },
          { lat: 12.9815, lng: 80.2180 }
        ],
        distanceKm: 3.9,
        etaMin: 11,
        history: ['09:50 IST — Proposed Match created', '10:01 IST — Coordinator CONFIRMED (awaiting Volunteer)']
      }
    ],
    alerts: [
      {
        id: 'ADV-1',
        authority: 'Sample Regional Disaster Office (SAMPLE ONLY)',
        severity: 'MODERATE',
        issuedAt: '10:00 IST',
        message: 'Sample advisory: Waterlogging observed along low-lying Velachery corridors. Verify corridor access with local authorities.'
      },
      {
        id: 'ADV-2',
        authority: 'Sample Meteorological Bulletin (SAMPLE ONLY)',
        severity: 'LOW',
        issuedAt: '08:30 IST',
        message: 'Sample advisory: Passing coastal showers expected through afternoon.'
      }
    ],
    communityReports: [
      {
        id: 'COM-1',
        area: 'Guindy Railway Subway (DEMO)',
        submittedAt: '10:15 IST',
        text: 'Knee-deep water near underpass; supply vans advised to bypass.',
        verified: false,
        flaggedCount: 0
      },
      {
        id: 'COM-2',
        area: 'Perungudi Service Lane (DEMO)',
        submittedAt: '10:30 IST',
        text: 'Northbound service lane clear for medium vans.',
        verified: true,
        flaggedCount: 0
      }
    ],
    checklist: [
      { id: 'chk-water', label: 'Drinking water and purification tablets sealed', checked: true },
      { id: 'chk-food', label: 'Essential dry food kits inspected and packed', checked: true },
      { id: 'chk-clothes', label: 'Dry clothes and blankets packed in waterproof bags', checked: true },
      { id: 'chk-firstaid', label: 'First aid supplies and expiry dates checked', checked: false },
      { id: 'chk-docs', label: 'Dispatch manifests and local permits ready', checked: true },
      { id: 'chk-contacts', label: 'Emergency coordinator and depot contact roster verified', checked: false }
    ]
  };
}
