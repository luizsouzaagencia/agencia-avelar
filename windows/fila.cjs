'use strict'
// Keep ordering per chat. Device, editor and browser jobs also share their resource.
function previous(jobs,chat,shared){
  return jobs.findLast(job=>!job.conversation&&(job.run.chat===chat||(shared&&job.shared)))
}
module.exports={previous}
