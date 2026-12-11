import { useEffect, useState } from "react";
import { addPayment } from "../services/paymentsService";
import { supabase } from "../services/supabase";


export default function PaymentModal({
  open,
  onClose,
  projectId,
  onSaved,
}) {


  const [paymentDate, setPaymentDate] =
    useState(
      new Date()
      .toISOString()
      .split("T")[0]
    );


  const [amount, setAmount] =
    useState("");


  const [paymentType, setPaymentType] =
  useState("Installment");


  const [paymentMode, setPaymentMode] =
    useState("Cash");
const [loading, setLoading] =
    useState(false);

const [customers, setCustomers] = useState([]);

const [selectedCustomer, setSelectedCustomer] = useState("");

const [selectedProject, setSelectedProject] = useState("");

useEffect(() => {
  const selectedProjectData = customers
    .find((customer) => String(customer.id) === String(selectedCustomer))
    ?.projects?.find(
      (project) => String(project.id) === String(selectedProject)
    );

  const remainingAmount = Number(selectedProjectData?.remaining || 0);
  const enteredAmount = Number(amount || 0);

  if (
    remainingAmount > 0 &&
    enteredAmount > 0 &&
    enteredAmount === remainingAmount
  ) {
    setPaymentType("Final Payment");
  } else {
    setPaymentType("Installment");
  }
}, [amount, selectedCustomer, selectedProject, customers]);

useEffect(() => {

  if (open) {


    loadCustomers();


    setPaymentDate(
      new Date().toISOString().split("T")[0]
    );

    setAmount("");

    setPaymentType("Installment");

    setPaymentMode("Cash");
setSelectedCustomer("");

    setSelectedProject("");


  }

}, [open]);

async function loadCustomers(){

  try {

    // Get customers
    const { data: customersData, error: customerError } =
  await supabase
    .from("customers")
    .select(`
      id,
      customer_name
    `)
    .order("customer_name");


    if(customerError)
      throw customerError;



    // Get projects
    const { data: projectsData, error: projectError } =
  await supabase
    .from("projects")
    .select(`
      id,
      project_no,
      customer_id,
      status,
      remaining
    `);


    if(projectError)
      throw projectError;



    // Attach projects manually
    const finalCustomers =
  customersData
    .map((customer) => {

      const customerProjects =
        projectsData.filter(
          (project) =>
            project.customer_id === customer.id
        );

      return {
        ...customer,
        projects: customerProjects,
      };

    })
    .filter((customer) => {

      // Hide customer if their project is Completed
      return !customer.projects.some(
        (project) =>
          String(project.status || "").toLowerCase() ===
          "completed"
      );

    });


setCustomers(finalCustomers);


  }
  
  catch(error){

  console.error("FULL CUSTOMER LOAD ERROR:", error);

  alert(
    error.message || "Failed to load customers."
  );

}

}

  async function handleSubmit(e) {

    e.preventDefault();



    if(!amount){

      alert(
        "Enter payment amount"
      );

      return;

    }




    try {


      setLoading(true);



      const payment = {


        project_id: projectId || selectedProject,


        payment_date:
          paymentDate,


        amount:
          Number(amount),


        payment_type:
          paymentType,


        payment_mode:
          paymentMode,


        reference_no: "",


        remarks: "",

      };


console.log("Saving Payment:", payment);
console.log("Payment Payload Before Save:", payment);
      const data =
  await addPayment(payment);



      onSaved(data);



      onClose();



    } catch(error) {


      console.log(error);

      alert(error.message);



    } finally {


      setLoading(false);


    }


  }






  if(!open)
    return null;





  return (


    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4 overflow-y-auto">


      <div className="bg-white w-full max-w-6xl rounded-xl p-6 max-h-[90vh] overflow-y-auto">



        <h2 className="text-xl font-bold mb-4">
          Add Payment
        </h2>





        <form
          onSubmit={handleSubmit}
          className="grid grid-cols-1 md:grid-cols-3 gap-4 items-start"
        >





          <div>

            <label>
              Payment Date
            </label>


            <input

              type="date"

              className="border p-2 w-full rounded"

              value={paymentDate}

              onChange={(e)=>
                    setPaymentDate(
                  e.target.value
                )
              }

            />

          </div>


<div>

<label>
Customer
</label>


<select

className="border p-2 w-full rounded"

value={selectedCustomer}

onChange={(e)=>{

const customerId = e.target.value;

setSelectedCustomer(customerId);


const customer = customers.find(
(c)=>c.id === customerId
);


const project = customer?.projects?.[0];



setSelectedProject(
  project?.id || ""
);


}}

>


<option value="">
Select Customer
</option>


{customers.map((customer)=>(

<option
key={customer.id}
value={customer.id}
>

{customer.customer_name}

</option>

))}


</select>


</div>

<div className="grid grid-cols-2 gap-2">
  <div>
    <label className="block text-sm font-medium mb-1">
      Project No
    </label>
    <input
      type="text"
      className="border p-2 w-full rounded bg-slate-50"
      value={
        customers
          .find((customer) => String(customer.id) === String(selectedCustomer))
          ?.projects?.find(
            (project) => String(project.id) === String(selectedProject)
          )?.project_no || ""
      }
      readOnly
      placeholder="Select customer first"
    />
  </div>

  <div>
    <label className="block text-sm font-medium mb-1">
      Remaining Amount
    </label>
    <div className="border border-red-200 bg-red-50 rounded px-3 py-2 min-h-[42px] flex items-center">
      <span className="text-base font-bold text-red-600">
        {"\u20B9"} {Math.max(
          0,
          Number(
            customers
              .find((customer) => String(customer.id) === String(selectedCustomer))
              ?.projects?.find(
                (project) => String(project.id) === String(selectedProject)
              )?.remaining ?? 0
          ) - Math.max(0, Number(amount) || 0)
        ).toLocaleString("en-IN")}
      </span>
    </div>
  </div>
</div>

          <div>

            <label>
              Amount
            </label>


            <input

              type="number"

              className="border p-2 w-full rounded"

              value={amount}

              onChange={(e)=>
                setAmount(
                  e.target.value
                )
              }

            />

          </div>






          <div>

            <label>
              Payment Type
            </label>


            <select

  className="border p-2 w-full rounded"

  value={paymentType}

  disabled

>

  <option>
    Installment
  </option>

  <option>
    Final Payment
  </option>


</select>


          </div>







          <div>

            <label>
              Payment Mode
            </label>


            <select

              className="border p-2 w-full rounded"

              value={paymentMode}

              onChange={(e)=>
                setPaymentMode(
                  e.target.value
                )
              }

            >

              <option>
                Cash
              </option>


              <option>
                UPI
              </option>


              <option>
                Bank Transfer
              </option>


              <option>
                Cheque
              </option>


            </select>


          </div>







          








          <div className="md:col-span-3 flex justify-end gap-3 w-full">


            <button

              type="button"

              onClick={onClose}

              className="border px-4 py-2 rounded"

            >
              Cancel
            </button>




            <button

              type="submit"

              disabled={loading}

              className="bg-green-600 text-white px-4 py-2 rounded"

            >

              {loading
              ? "Saving..."
              : "Save Payment"}


            </button>



          </div>






        </form>


      </div>


    </div>

  );


}