/**
 * Content of the How to help page. Every entry was checked against the linked official pages on HELP_CHECKED;
 * docs/help_page_sources.md records what each page said and what was left out. Update both together.
 * Phone numbers appear only if the organization's own site publishes them. No individuals' names or contacts.
 */
export const HELP_CHECKED = { iso: "2026-11-28", label: "November 28, 2026" };
export const HELP_DISCLAIMER = "Listing isn’t an endorsement. Programs change; check with each organization.";

export type HelpEntry = {
  name: string;
  /** Optional link on the organization's name (its home page). */
  url?: string;
  text: string;
  links: { label: string; url: string }[];
  phone?: { label: string; tel: string; note?: string };
};
export type HelpGroup = { id: string; title: string; note?: string; entries: HelpEntry[] };
export type HelpSection = { id: string; number: string; title: string; audience: string; intro?: string; groups: HelpGroup[] };

export const HELP_SECTIONS: HelpSection[] = [
  {
    id: "find-food",
    number: "01",
    title: "Find fresh food now",
    audience: "For residents",
    groups: [
      {
        id: "pay",
        title: "Help paying for food",
        entries: [
          {
            name: "Food and Nutrition Services (SNAP), Mecklenburg County",
            text: "Apply for SNAP, called Food and Nutrition Services in North Carolina, online, by phone or on paper.",
            links: [
              { label: "How to apply (Mecklenburg County)", url: "https://dcr.mecknc.gov/Apply-for-Benefits" },
              { label: "Apply online with ePASS", url: "https://epass.nc.gov/" },
            ],
            phone: { label: "704-336-3000", tel: "+17043363000" },
          },
          {
            name: "Second Harvest Food Bank of Metrolina: SNAP assistance",
            text: "Helps people apply for or renew SNAP.",
            links: [{ label: "SNAP assistance", url: "https://www.secondharvestmetrolina.org/need-food/snap-assistance" }],
            phone: { label: "704-376-1785", tel: "+17043761785", note: "then option 1" },
          },
          {
            name: "SNAP Double Bucks",
            text: "At participating farmers markets, matches what you spend with SNAP, up to $20 per visit, with no sign-up.",
            links: [
              { label: "Markets that take part (Mecklenburg County)", url: "https://health.mecknc.gov/services/food-security/farmers-markets" },
              { label: "How it works (Food Policy Council)", url: "https://www.charlottefoodpolicy.com/snapdoublebucks" },
            ],
          },
          {
            name: "WIC and WIC at Farmers Markets",
            text: "WIC supports eligible pregnant and postpartum women, infants and children up to age 5; its $30 farmers market benefit runs May to September (the 2026 season has ended).",
            links: [
              { label: "WIC in Mecklenburg County", url: "https://health.mecknc.gov/Maternal-and-Child-Health/wic" },
              { label: "WIC at Farmers Markets", url: "https://health.mecknc.gov/service/wic-farmers-markets" },
            ],
            phone: { label: "704-336-6500", tel: "+17043366500" },
          },
          {
            name: "Senior Farmers’ Market Nutrition Program",
            text: "Gives $50 in produce vouchers to income-eligible county residents aged 60 or older; it runs July 1 to September 30 (the 2026 season has ended), with sign-up in person at participating markets.",
            links: [
              { label: "Eligibility and markets (Mecklenburg County)", url: "https://health.mecknc.gov/services/food-security/farmers-markets" },
              { label: "Season dates (Food Policy Council)", url: "https://www.charlottefoodpolicy.com/seniorvouchers" },
            ],
          },
        ],
      },
      {
        id: "get-there",
        title: "Getting fresh food",
        entries: [
          {
            name: "Rides to farmers markets",
            text: "People 60 or older and people with disabilities may qualify for $1.50 rides each way; SNAP recipients in certain ZIP codes can get 4 free round trips to participating markets.",
            links: [
              { label: "Transportation options (Mecklenburg County)", url: "https://health.mecknc.gov/services/food-security/farmers-markets" },
              { label: "Check SNAP ride eligibility", url: "https://health.mecknc.gov/service/farmers-market-transportation-program" },
            ],
            phone: { label: "704-336-4547", tel: "+17043364547", note: "$1.50 rides" },
          },
          {
            name: "The Bulb Mobile Market",
            text: "A nonprofit mobile market that brings fresh produce to neighborhoods. Check their current schedule before visiting.",
            links: [{ label: "Market locations", url: "https://www.thebulbgallery.org/marketsites" }],
          },
        ],
      },
      {
        id: "pantries",
        title: "Food pantries and referrals",
        entries: [
          {
            name: "Nourish Up",
            text: "Provides groceries through a network of food pantries, grocery delivery and Meals on Wheels (formerly Loaves & Fishes/Friendship Trays).",
            links: [{ label: "Find a pantry", url: "https://nourishup.org/pantries/" }],
            phone: { label: "704-523-4333", tel: "+17045234333" },
          },
          {
            name: "Second Harvest Food Bank of Metrolina",
            text: "A regional food bank with a finder for pantries, soup kitchens and food distributions.",
            links: [{ label: "Find food near you", url: "https://www.secondharvestmetrolina.org/need-food/find-food-near-you" }],
            phone: { label: "704-376-1785", tel: "+17043761785" },
          },
          {
            name: "A Brighter Day Outreach",
            text: "A free food pantry in west Charlotte’s Historic Hoskins area, by appointment on Tuesdays and Thursdays, 12 to 4 p.m., at 510 Sinclair Street.",
            links: [{ label: "Book a pantry visit", url: "https://www.abrighterdayoutreach.org/get-assistance" }],
            phone: { label: "704-612-6390", tel: "+17046126390" },
          },
          {
            name: "NC 211",
            text: "A free, confidential line, open at all hours, that connects you to food and other local help.",
            links: [{ label: "Search NC 211", url: "https://nc211.org/" }],
            phone: { label: "2-1-1", tel: "211", note: "or 888-892-1162" },
          },
        ],
      },
      {
        id: "uncc",
        title: "For UNC Charlotte students",
        entries: [
          {
            name: "Jamil Niner Student Pantry",
            text: "Free food and essentials for registered UNC Charlotte students and current employees, at 1224 John Kirk Drive. See its appointments page for how to visit and current hours.",
            links: [{ label: "Shopping appointments and hours", url: "https://ninerpantry.charlotte.edu/shopping-appointments-and-faqs" }],
            phone: { label: "704-687-7304", tel: "+17046877304" },
          },
        ],
      },
    ],
  },
  {
    id: "keep-snap",
    number: "02",
    title: "Help a store keep accepting SNAP",
    audience: "For store owners and supporters",
    groups: [
      {
        id: "standards",
        title: "New stocking standards",
        note: "USDA moved the deadline on November 13, 2026: SNAP retailers must meet the new standards by February 11, 2027 (the date was originally November 4, 2026). Most stores must keep 7 varieties in each of 4 staple food groups, with a perishable item in at least 3 of the groups. A store that does not meet them will be withdrawn from SNAP.",
        entries: [
          {
            name: "USDA: SNAP stocking standards rule",
            text: "The official rule overview, with example ways to comply and a calculator for checking your shelves.",
            links: [
              { label: "Rule overview", url: "https://www.fna.usda.gov/snap/retailer/stocking-standards-rule" },
              { label: "Retailer questions and answers", url: "https://www.fna.usda.gov/snap/retailer/stocking-standards-rule/faqs" },
              { label: "Stocking calculator", url: "https://www.fna.usda.gov/snap/retailer/stocking-standards-rule/calculator" },
              { label: "Final rule (Federal Register)", url: "https://www.federalregister.gov/documents/2026/05/08/2026-09137/updated-staple-food-stocking-standards-for-retailers-in-the-supplemental-nutrition-assistance" },
            ],
          },
          {
            name: "USDA notice of the 90-day extension",
            text: "The November 13, 2026 announcement that gives February 11, 2027 as the compliance date.",
            links: [{ label: "Read the notice", url: "https://content.govdelivery.com/accounts/USFNS/bulletins/432bea4" }],
          },
        ],
      },
      {
        id: "shop-local",
        title: "Shop at local small grocers",
        note: "If you can, do some of your regular shopping at a small grocery near you that accepts SNAP. Ask the owner what would help, and share the USDA tools above.",
        entries: [],
      },
    ],
  },
  {
    id: "volunteer",
    number: "03",
    title: "Volunteer or donate",
    audience: "Food banks, pantries, farms and charities serving Mecklenburg",
    groups: [
      {
        id: "give",
        title: "Where to give time, food or money",
        entries: [
          {
            name: "Second Harvest Food Bank of Metrolina",
            text: "A regional food bank that relies on individual and group volunteers.",
            links: [{ label: "Volunteer", url: "https://www.secondharvestmetrolina.org/ways-to-give/give-time-by-volunteering/volunteer" }],
          },
          {
            name: "Nourish Up",
            text: "Takes volunteers and donations of food and money for its pantries and meal delivery (formerly Loaves & Fishes/Friendship Trays).",
            links: [
              { label: "Volunteer", url: "https://nourishup.org/volunteer/" },
              { label: "Donate food", url: "https://nourishup.org/donatefood/" },
            ],
          },
          {
            name: "A Brighter Day Outreach",
            text: "Needs help on pantry distribution days and accepts donations in west Charlotte.",
            links: [{ label: "Volunteer or donate", url: "https://www.abrighterdayoutreach.org/get-involved" }],
          },
          {
            name: "Deep Roots CPS Farm",
            text: "An urban farm on Primm Road in Charlotte that opens volunteer days seasonally; sign up to hear when they are scheduled.",
            links: [{ label: "Volunteer at the farm", url: "https://www.deeprootscpsfarm.com/volunteer" }],
          },
          {
            name: "The Bulb Mobile Market",
            text: "A nonprofit mobile produce market that takes volunteers and donations.",
            links: [{ label: "Volunteer", url: "https://www.thebulbgallery.org/volunteertoday" }],
          },
          {
            // Checked 2026-11-30 (docs/help_page_sources.md). A charity, not a food bank or pantry: do not describe it as one.
            name: "Project Sol",
            url: "https://projectsol.org/",
            text: "A Charlotte-based charity supporting people facing illness, hardship or isolation. It runs volunteer projects including food drives and sandwich-making for local shelters.",
            links: [{ label: "Ways to get involved", url: "https://projectsol.org/elementor-230/" }],
          },
          {
            name: "Jamil Niner Student Pantry",
            text: "UNC Charlotte students can sign up for weekly volunteer shifts on Niner Engage; student and staff groups can volunteer too.",
            links: [{ label: "Get involved", url: "https://ninerpantry.charlotte.edu/get-involved" }],
          },
        ],
      },
    ],
  },
  {
    id: "speak-up",
    number: "04",
    title: "Speak up",
    audience: "Shape local food decisions",
    groups: [
      {
        id: "meetings",
        title: "Councils and public meetings",
        entries: [
          {
            name: "Charlotte-Mecklenburg Food Policy Council",
            text: "Advocates for local food policy; join its mailing list or Community Hub for policy updates and upcoming events (we found no fixed public meeting schedule on its site).",
            links: [
              { label: "Community Hub", url: "https://www.charlottefoodpolicy.com/cmfpccommunityhub" },
              { label: "About the council", url: "https://www.charlottefoodpolicy.com/about-us" },
            ],
          },
          {
            name: "Mecklenburg Board of County Commissioners",
            text: "Adopts the county budget and welcomes public comment; use “Register to Speak” on its page and check the meeting calendar for agendas.",
            links: [
              { label: "Board page and Register to Speak", url: "https://bocc.mecknc.gov/" },
              { label: "Meeting calendar and agendas", url: "https://mecklenburg.legistar.com/Calendar.aspx" },
            ],
          },
        ],
      },
    ],
  },
];
